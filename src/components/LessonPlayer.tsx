"use client";
// Plays one lesson: story -> watch -> poke -> predict -> fix -> challenge -> recap.
// Each step keeps its own state, so the child can go back and forth.
// Layout (fills the space between the top bar and the world map, no page scroll):
//   [ stage            ] [ guide ]
//   [ code (if any)    ] [       ]
// Whatever the child should do next (type, Run, pick an answer, Next) gently
// pulses, and after a few idle seconds a hand points at it.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import type { JudgeResult, Lesson, RunResult, Step } from "@/lib/types";
import { useLocale } from "@/lib/i18n";
import { runner } from "@/lib/runner";
import { friendlyError } from "@/lib/errors";
import { fillWords } from "@/lib/shared.mjs";
import { checkRule } from "@/lib/engine.mjs";
import { charMarks, explainDiff } from "@/lib/diff";
import { chime } from "@/lib/sfx";
import { Stage } from "./Stage";
import { CodeEditor, SYMBOLS, type CodeEditorHandle } from "./CodeEditor";
import { GuidePanel, SpeakButton, SpokenText } from "./Guide";
import { ResultView } from "./ResultView";
import { usePlayback } from "./usePlayback";
import { Pip, type Mood } from "./Pip";

interface StepState {
  code: string;
  run?: RunResult;
  judge?: JudgeResult;
  choice?: number;
  hints: number;
  fails: number;
  passed: boolean;
  stars: number | null;
  parked: boolean;
  goalHit: boolean; // reached the poke goal at some point (unlocks moving on)
  goalNow?: boolean; // the latest run reached the poke goal
  goalMissedRule?: boolean; // the latest run printed the goal, but not the way the step asks (require)
  ranCode?: string; // the code as it was on the last run, to tell if it changed since
  hintedAt?: number; // how many fails there were when the last hint was opened
}

// The one thing the child should do next.
type NextAction = "next" | "run" | "editor" | "choices" | "hint" | null;

const norm = (s: string) =>
  s
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .join("\n")
    .replace(/\n+$/, "");
const toLines = (s: string) => (norm(s) === "" ? [] : norm(s).split("\n"));

export function LessonPlayer({
  lesson,
  strings,
  autoRead,
  onComplete,
  onNextLesson,
}: {
  lesson: Lesson;
  strings: Record<string, string>;
  autoRead: boolean;
  onComplete: (result: { stars: number; parked: boolean; card?: string }) => void;
  onNextLesson: () => void;
}) {
  const { t, errors } = useLocale();
  const editor = useRef<CodeEditorHandle>(null);

  // ----- words and text in the current language -----
  const words = useMemo(() => {
    const w: Record<string, string> = { ...(lesson.words ?? {}) };
    for (const k of Object.keys(w)) if (strings[`words.${k}`]) w[k] = strings[`words.${k}`];
    return w;
  }, [lesson, strings]);
  const W = useCallback((s?: string) => fillWords(s ?? "", words) as string, [words]);
  const L = useCallback((key: string, fallback?: string) => W(strings[key] ?? fallback ?? ""), [strings, W]);

  const initial = useCallback(
    (step: Step): StepState => ({
      code: W(step.kind === "challenge" ? (step.starter ?? "") : (step.code ?? "")),
      hints: 0,
      fails: 0,
      passed: false,
      stars: null,
      parked: false,
      goalHit: false,
    }),
    [W],
  );

  const [index, setIndex] = useState(0);
  const [states, setStates] = useState<Record<string, StepState>>(() => Object.fromEntries(lesson.steps.map((s) => [s.id, initial(s)])));
  const [missionDone, setMissionDone] = useState<boolean[]>(() => (lesson.mission ?? []).map(() => false));
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  // Celebrations: bump `celebrate` to throw confetti over the stage.
  const [celebrate, setCelebrate] = useState(0);
  const [celebrateStars, setCelebrateStars] = useState<number | null>(null);
  // The hint the child just opened, so only that one is read aloud.
  const [freshHint, setFreshHint] = useState<number | null>(null);
  // The crash intro plays once, on the story step of a "crash-landing" lesson.
  const [introDone, setIntroDone] = useState(false);
  const reduceMotion = useReducedMotion();
  const pb = usePlayback();

  const step = lesson.steps[index];
  const scene = step.scene ?? lesson.steps[0].scene;
  const playIntro = scene === "crash-landing" && step.kind === "story" && !introDone && !reduceMotion;
  const st = states[step.id];
  const update = (id: string, patch: Partial<StepState>) => setStates((s) => ({ ...s, [id]: { ...s[id], ...patch } }));
  const tick = (i?: number) => {
    if (i != null) setMissionDone((m) => m.map((v, j) => (j === i ? true : v)));
  };
  const party = (stars: number | null = null, big = false) => {
    setCelebrateStars(stars);
    setCelebrate((c) => c + 1);
    if (autoRead) chime(big || stars != null ? "big" : "small");
  };

  const tests = useMemo(
    () => (step.tests ?? []).map((tc) => ({ ...tc, expected_output: W(tc.expected_output), input: W(tc.input) })),
    [step, W],
  );
  const shownTest = st.judge ? (st.judge.results.find((r) => !r.ok) ?? st.judge.results[0]) : undefined;
  const lastEvents = st.run?.events ?? shownTest?.events ?? null;
  const lastError = st.run?.error ?? shownTest?.error ?? null;

  // ----- running code -----
  // `rightGuess`: a predict answer was right, so cheer once the run has played.
  const runStep = async (s: Step = step, rightGuess = false) => {
    const cur = states[s.id];
    setBusy(true);
    try {
      if (s.kind === "watch" || s.kind === "predict" || s.kind === "poke") {
        const code = s.kind === "poke" ? cur.code : W(s.code);
        const r = await runner.run(code);
        const outputOk = !!s.goal_output && !r.error && norm(r.stdout) === norm(W(s.goal_output));
        // The goal also has to be reached the way the step asks (e.g. really using +).
        const ruleOk = !s.require || checkRule(code, s.require) !== false;
        const goalNow = outputOk && ruleOk;
        update(s.id, { run: r, ranCode: code, goalHit: cur.goalHit || goalNow, goalNow, goalMissedRule: outputOk && !ruleOk });
        if (s.kind === "watch") tick(s.mission);
        pb.play(r.events, "normal", () => {
          if (goalNow || rightGuess) party();
          else if (s.kind === "poke" && !s.goal_output && !r.error && r.stdout.trim() && autoRead) chime("small");
        });
      } else if (s.kind === "fix" || s.kind === "challenge") {
        const j = await runner.judge(cur.code, tests, s.bonus_rule, s.require);
        const hints = s.hints ?? [];
        const usedBigHint = hints.length >= 3 && cur.hints >= hints.length;
        const stars = s.kind === "challenge" && j.passed ? (usedBigHint ? 1 : j.bonus === false ? 2 : 3) : null;
        // Running the same code again isn't another try, so it doesn't count towards hints or "Try it later".
        const changed = cur.code !== cur.ranCode;
        update(s.id, {
          judge: j,
          ranCode: cur.code,
          passed: cur.passed || j.passed,
          stars: j.passed ? Math.max(stars ?? 0, cur.stars ?? 0) || null : cur.stars,
          fails: j.passed || !changed ? cur.fails : cur.fails + 1,
        });
        if (j.passed) tick(s.mission);
        const shown = j.results.find((r) => !r.ok) ?? j.results[0];
        const better = j.passed && (!cur.passed || (stars ?? 0) > (cur.stars ?? 0));
        pb.play(shown?.events ?? [], "normal", () => {
          if (better) party(stars);
        });
      }
    } finally {
      setBusy(false);
    }
  };

  // Entering a step: watch steps run by themselves; finished steps show their last run.
  useEffect(() => {
    pb.reset();
    setFreshHint(null);
    setCelebrate(0);
    const cur = states[step.id];
    const events = cur.run?.events ?? (cur.judge ? (cur.judge.results.find((r) => !r.ok) ?? cur.judge.results[0])?.events : null);
    if (events) pb.showAll(events);
    else if (step.kind === "watch") void runStep();
    if (step.kind === "recap" && !completed) {
      setCompleted(true);
      const ch = lesson.steps.find((s) => s.kind === "challenge");
      const chs = ch ? states[ch.id] : undefined;
      onComplete({ stars: chs?.stars ?? 0, parked: !!chs?.parked && !chs?.passed, card: lesson.card?.word });
    }
    if (step.kind === "recap") party(null, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const go = (i: number) => {
    if (i < 0 || i >= lesson.steps.length) return;
    setIntroDone(true);
    setIndex(i);
  };

  // ----- what Pip says and how Pip looks -----
  const hints = (step.hints ?? []).map((h, i) => L(`${step.id}.hints.${i}`, h));
  const nextHintIsBig = hints.length >= 3 && st.hints === hints.length - 1;

  // A wrong screen (no error): which line and which letters are different, and why.
  const wrongScreen = shownTest && !shownTest.ok && !shownTest.error ? shownTest : null;
  const diffLine = wrongScreen ? wrongScreen.first_diff : null;
  const marks = wrongScreen && diffLine != null ? charMarks(wrongScreen.got[diffLine] ?? "", wrongScreen.want[diffLine] ?? "") : null;
  const diffNote = wrongScreen ? explainDiff(wrongScreen.got, wrongScreen.want, diffLine) : null;

  // Pip's cheers vary from step to step (but not from render to render).
  const cheer = t(`say.cheer.${[...`${lesson.id}${step.id}`].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 5}`);
  const lastLine = (st.run?.stdout ?? "").trimEnd().split("\n").at(-1)?.trim().slice(0, 40) ?? "";

  let reaction: string | null = null;
  if (step.kind === "predict" && st.choice != null) {
    reaction = st.choice === step.answer ? L(`${step.id}.right`, step.right) : L(`${step.id}.wrong`, step.wrong);
  } else if (lastError && !pb.playing) {
    reaction = friendlyError(lastError, errors);
  } else if (step.kind === "poke" && st.run && !pb.playing) {
    if (st.goalNow && step.goal_reached) reaction = L(`${step.id}.goal_reached`, step.goal_reached);
    else if (st.goalMissedRule && step.require_hint) reaction = L(`${step.id}.require_hint`, step.require_hint);
    else if (lastLine) reaction = step.goal_output ? t("say.not_goal", { out: lastLine }) : t("say.said", { out: lastLine });
  } else if (st.judge && !pb.playing) {
    if (st.judge.passed) {
      const missedBonus = step.kind === "challenge" && st.judge.bonus === false;
      reaction = missedBonus ? `${cheer} ${L(`${step.id}.bonus_tip`, step.bonus_tip ?? t("stars.bonus_tip"))}` : cheer;
    } else if (st.judge.missed_rule) {
      reaction = L(`${step.id}.require_hint`, step.require_hint ?? t("result.fail"));
    } else {
      reaction = diffNote ? t(diffNote.key, diffNote.vars) + (diffNote.alsoCase ? ` ${t("diff.also_case")}` : "") : t("result.fail");
    }
    // Stuck: say out loud that a hint is waiting.
    if (!st.judge.passed && st.fails >= 3 && st.hints < hints.length) reaction += ` ${t("say.hint_offer")}`;
  }

  let mood: Mood = "idle";
  if (step.kind === "story") mood = "wave";
  else if (step.kind === "recap") mood = "happy";
  else if (pb.playing) mood = "talk";
  else if (lastError) mood = "confused";
  else if (st.passed || st.goalHit || (step.kind === "predict" && st.choice === step.answer)) mood = "happy";

  const canNext = step.kind === "predict" ? st.choice != null : step.kind === "fix" || step.kind === "challenge" ? st.passed || st.parked : true;
  const hasCode = ["watch", "poke", "predict", "fix", "challenge"].includes(step.kind);
  const editable = ["poke", "fix", "challenge"].includes(step.kind);
  const target = step.kind === "fix" || step.kind === "challenge" ? (tests[0] && !tests[0].hidden ? toLines(tests[0].expected_output) : null) : null;

  // On predict steps the choices are read out after the question.
  const choiceWords = (step.choices ?? []).map((c) => W(c));
  const choicesSaid =
    step.kind === "predict" && choiceWords.length > 1
      ? `${t("say.is_it")} ${choiceWords.slice(0, -1).map((c) => `${c}?`).join(" ")} ${t("say.or")} ${choiceWords.at(-1)}?`
      : undefined;

  // ----- what to do next -----
  // Nothing pulses while code is running, playing back, or the intro is on.
  const edited = st.code !== (st.ranCode ?? initial(step).code);
  let nextAction: NextAction = null;
  if (!busy && !pb.playing && !playIntro) {
    if (step.kind === "predict") nextAction = st.choice == null ? "choices" : "next";
    else if (step.kind === "poke") {
      // A run that ended in an error isn't done: point back at the code, not at Next.
      const done = !!st.run && !st.run.error && (!step.goal_output || st.goalHit);
      nextAction = done ? "next" : edited ? "run" : "editor";
    } else if (step.kind === "fix" || step.kind === "challenge") {
      if (st.passed || st.parked) nextAction = "next";
      else if (edited) nextAction = "run";
      // Stuck after 3 tries: point at the hint once per new fail.
      else if (st.fails >= 3 && st.hints < hints.length && st.hintedAt !== st.fails) nextAction = "hint";
      else nextAction = "editor";
    } else nextAction = "next"; // story, watch, recap
  }
  const nudge = (a: Exclude<NextAction, null>) => (nextAction === a ? " nudge" : "");

  const iconBtn = "grid h-8 w-8 place-items-center rounded-lg border-2 border-ink bg-card text-sm font-bold disabled:opacity-40";
  const replayControls = hasCode && lastEvents && (
    <>
      <button type="button" className={iconBtn} disabled={pb.playing || busy} onClick={() => pb.play(lastEvents, "normal")} title={t("btn.replay")} aria-label={t("btn.replay")}>
        ↺
      </button>
      <button type="button" className={iconBtn} disabled={pb.playing || busy} onClick={() => pb.play(lastEvents, "slow")} title={t("btn.slowmo")} aria-label={t("btn.slowmo")}>
        🐢
      </button>
      <button type="button" className={iconBtn} disabled={pb.playing || busy} onClick={() => pb.stepOnce(lastEvents)} title={t("btn.step")} aria-label={t("btn.step")}>
        ⏭
      </button>
    </>
  );

  const card = lesson.card;
  const challenge = lesson.steps.find((s) => s.kind === "challenge");
  const finalStars = challenge ? (states[challenge.id].stars ?? 0) : 0;

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_300px] grid-rows-[minmax(0,1fr)] gap-3">
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <Stage
          scene={scene}
          intro={playIntro}
          onIntroDone={() => setIntroDone(true)}
          mood={mood}
          glitch={!!lastError && !pb.playing}
          screen={pb.screen}
          placeholder={hasCode ? t("stage.empty") : ""}
          target={target}
          diffLine={diffLine}
          screenChars={!pb.playing ? marks?.a : null}
          targetChars={!pb.playing ? marks?.b : null}
          bubble={hasCode ? pb.bubble : null}
          celebrate={celebrate}
          celebrateStars={celebrateStars}
          controls={replayControls || undefined}
        >
          {step.kind === "recap" ? (
            <div className="flex items-end gap-4">
            <div className="hidden shrink-0 sm:block">
              <Pip mood="happy" size={110} />
            </div>
            <div className="panel w-full max-w-md p-5 text-center" data-testid="recap">
              <h2 className="text-2xl font-extrabold">{t("recap.title")}</h2>
              <div className="my-2 text-4xl text-[#e0a800]" aria-label={t("stars.earned", { n: finalStars })}>
                {"★".repeat(finalStars)}
                <span className="opacity-25">{"★".repeat(3 - finalStars)}</span>
              </div>
              {challenge && states[challenge.id].parked && !states[challenge.id].passed && <p className="font-semibold">{t("recap.parked")}</p>}
              {card && (
                <div className="mt-3 rounded-2xl border-2 border-ink bg-grape/40 p-3 text-left">
                  <div className="text-xs font-extrabold tracking-wide uppercase">{t("recap.card")}</div>
                  <div className="font-mono text-2xl font-bold">{card.word}</div>
                  <p className="mt-1 font-semibold">
                    {L("card.meaning", card.meaning)} <SpeakButton text={`${card.word}. ${L("card.meaning", card.meaning)}`} />
                  </p>
                  <code className="mt-2 block rounded bg-card px-2 py-1 font-mono">{W(card.example)}</code>
                </div>
              )}
            </div>
            </div>
          ) : undefined}
        </Stage>

        {hasCode && (
          <section className="flex shrink-0 flex-col gap-2 rounded-2xl border-2 border-ink bg-card p-3" aria-label={t("editor.code")}>
            <div className="flex flex-wrap items-center gap-1.5">
              {editable &&
                SYMBOLS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="grid h-8 min-w-8 place-items-center rounded-lg border-2 border-ink bg-card px-1 font-mono text-sm font-bold hover:bg-soft"
                    onClick={() => editor.current?.insert(s)}
                    aria-label={`insert ${s}`}
                  >
                    {s}
                  </button>
                ))}
              <div className="ml-auto flex items-center gap-2">
                {editable && (
                  <button
                    type="button"
                    className={iconBtn}
                    onClick={() => update(step.id, { code: initial(step).code, run: undefined, judge: undefined })}
                    title={t("btn.reset")}
                    aria-label={t("btn.reset")}
                  >
                    ⟲
                  </button>
                )}
                {(step.kind !== "predict" || st.choice != null) && (
                  <button type="button" className={`btn btn-go${nudge("run")}`} disabled={busy || pb.playing} onClick={() => void runStep()} data-testid="run">
                    ▶ {busy ? t("btn.running") : t("btn.run")}
                  </button>
                )}
              </div>
            </div>

            <div className={`rounded-xl${nextAction === "editor" ? " nudge-area" : ""}`} data-testid="editor-wrap">
            <CodeEditor
              key={step.id}
              ref={editor}
              value={editable ? st.code : W(step.code)}
              onChange={editable ? (code) => update(step.id, { code }) : undefined}
              readOnly={!editable}
              runLine={pb.line}
              errorLine={!pb.playing ? (lastError?.line ?? null) : null}
              onRunShortcut={() => void runStep()}
            />
            </div>

            {st.judge && !pb.playing && <ResultView result={st.judge} stars={step.kind === "challenge" ? st.stars : null} />}
          </section>
        )}
      </div>

      <GuidePanel
        stepLabel={`${t("step.count", { n: index + 1, total: lesson.steps.length })} · ${t(`step.${step.kind}`)}`}
        text={L(`${step.id}.pip`, step.pip)}
        extra={choicesSaid}
        reaction={reaction}
        autoRead={autoRead}
        mission={(lesson.mission ?? []).map((m, i) => L(`mission.${i}`, m))}
        missionDone={missionDone}
        footer={
          <>
            <button type="button" className="btn" disabled={index === 0} onClick={() => go(index - 1)} aria-label={t("btn.back")} title={t("btn.back")}>
              ←
            </button>
            {step.kind === "recap" ? (
              <button type="button" className={`btn btn-go flex-1${nudge("next")}`} onClick={onNextLesson} data-testid="next-lesson">
                {t("btn.next_lesson")} →
              </button>
            ) : (
              <button type="button" className={`btn btn-go flex-1${nudge("next")}`} disabled={!canNext} onClick={() => go(index + 1)} data-testid="next">
                {t("btn.next")} →
              </button>
            )}
          </>
        }
      >
        {step.kind === "predict" && (
          <div className={`grid gap-2 rounded-xl${nextAction === "choices" ? " nudge-area" : ""}`}>
            {(step.choices ?? []).map((c, i) => {
              const picked = st.choice === i;
              const right = st.choice != null && i === step.answer;
              return (
                <div key={i} className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={st.choice != null || busy}
                    onClick={() => {
                      update(step.id, { choice: i });
                      tick(step.mission);
                      void runStep(step, i === step.answer);
                    }}
                    className={`btn flex-1 justify-start font-mono ${right ? "!bg-leaf !opacity-100" : picked ? "!bg-berry-soft !opacity-100" : ""}`}
                    data-testid={`choice-${i}`}
                  >
                    {W(c)}
                  </button>
                  <SpeakButton text={W(c)} />
                </div>
              );
            })}
          </div>
        )}

        {(step.kind === "fix" || step.kind === "challenge") && hints.length > 0 && (
          <div data-testid="hints">
            {st.hints > 0 && (
              <ol className="mb-2 space-y-1">
                {hints.slice(0, st.hints).map((h, i) => (
                  <li key={i} className="flex gap-1.5 rounded-lg bg-sky-soft px-2 py-1">
                    <span aria-hidden>💡</span>
                    <SpokenText text={h} size="sm" mono={/\w\(/.test(h)} autoRead={autoRead && freshHint === i} />
                  </li>
                ))}
              </ol>
            )}
            <div className="flex flex-wrap gap-2">
              {st.hints < hints.length && !st.passed && (
                <button
                  type="button"
                  className={`btn btn-small ${st.fails >= 3 ? "!bg-sun" : ""}${nudge("hint")}`}
                  onClick={() => {
                    update(step.id, { hints: st.hints + 1, hintedAt: st.fails });
                    setFreshHint(st.hints);
                  }}
                  title={st.fails >= 3 ? t("hint.offer") : undefined}
                >
                  💡 {nextHintIsBig ? t("hint.big") : t("btn.hint")}
                </button>
              )}
              {st.fails >= 5 && !st.passed && !st.parked && (
                <button type="button" className="btn btn-small" onClick={() => update(step.id, { parked: true })}>
                  {t("btn.later")}
                </button>
              )}
            </div>
          </div>
        )}
      </GuidePanel>

    </div>
  );
}
