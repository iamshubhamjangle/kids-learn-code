"use client";
// Plays one lesson: story -> watch -> poke -> predict -> fix -> challenge -> recap.
// Each step keeps its own state, so the child can go back and forth.
// Layout (fills the space between the top bar and the world map, no page scroll):
//   [ stage            ] [ guide ]
//   [ code (if any)    ] [       ]
//   [ step bar                   ]

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JudgeResult, Lesson, RunResult, Step } from "@/lib/types";
import { useLocale } from "@/lib/i18n";
import { runner } from "@/lib/runner";
import { friendlyError } from "@/lib/errors";
import { fillWords } from "@/lib/shared.mjs";
import { Stage } from "./Stage";
import { CodeEditor, SYMBOLS, type CodeEditorHandle } from "./CodeEditor";
import { GuidePanel } from "./Guide";
import { ResultView } from "./ResultView";
import { Stepper } from "./Chrome";
import { usePlayback } from "./usePlayback";
import type { Mood } from "./Pip";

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
  goalHit: boolean;
}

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
  const [reached, setReached] = useState(0);
  const [states, setStates] = useState<Record<string, StepState>>(() => Object.fromEntries(lesson.steps.map((s) => [s.id, initial(s)])));
  const [missionDone, setMissionDone] = useState<boolean[]>(() => (lesson.mission ?? []).map(() => false));
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const pb = usePlayback();

  const step = lesson.steps[index];
  const st = states[step.id];
  const update = (id: string, patch: Partial<StepState>) => setStates((s) => ({ ...s, [id]: { ...s[id], ...patch } }));
  const tick = (i?: number) => {
    if (i != null) setMissionDone((m) => m.map((v, j) => (j === i ? true : v)));
  };

  const tests = useMemo(
    () => (step.tests ?? []).map((tc) => ({ ...tc, expected_output: W(tc.expected_output), input: W(tc.input) })),
    [step, W],
  );
  const shownTest = st.judge ? (st.judge.results.find((r) => !r.ok) ?? st.judge.results[0]) : undefined;
  const lastEvents = st.run?.events ?? shownTest?.events ?? null;
  const lastError = st.run?.error ?? shownTest?.error ?? null;

  // ----- running code -----
  const runStep = async (s: Step = step) => {
    const cur = states[s.id];
    setBusy(true);
    try {
      if (s.kind === "watch" || s.kind === "predict" || s.kind === "poke") {
        const code = s.kind === "poke" ? cur.code : W(s.code);
        const r = await runner.run(code);
        const goalHit = !!s.goal_output && !r.error && norm(r.stdout) === norm(W(s.goal_output));
        update(s.id, { run: r, goalHit: cur.goalHit || goalHit });
        if (s.kind === "watch") tick(s.mission);
        pb.play(r.events);
      } else if (s.kind === "fix" || s.kind === "challenge") {
        const j = await runner.judge(cur.code, tests, s.bonus_rule);
        const hints = s.hints ?? [];
        const usedBigHint = hints.length >= 3 && cur.hints >= hints.length;
        const stars = s.kind === "challenge" && j.passed ? (usedBigHint ? 1 : j.bonus === false ? 2 : 3) : null;
        update(s.id, {
          judge: j,
          passed: cur.passed || j.passed,
          stars: j.passed ? Math.max(stars ?? 0, cur.stars ?? 0) || null : cur.stars,
          fails: j.passed ? cur.fails : cur.fails + 1,
        });
        if (j.passed) tick(s.mission);
        const shown = j.results.find((r) => !r.ok) ?? j.results[0];
        pb.play(shown?.events ?? []);
      }
    } finally {
      setBusy(false);
    }
  };

  // Entering a step: watch steps run by themselves; finished steps show their last run.
  useEffect(() => {
    pb.reset();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const go = (i: number) => {
    if (i < 0 || i >= lesson.steps.length) return;
    setIndex(i);
    setReached((r) => Math.max(r, i));
  };

  // ----- what Pip says and how Pip looks -----
  let reaction: string | null = null;
  if (step.kind === "predict" && st.choice != null) {
    reaction = st.choice === step.answer ? L(`${step.id}.right`, step.right) : L(`${step.id}.wrong`, step.wrong);
  } else if (lastError && !pb.playing) {
    reaction = friendlyError(lastError, errors);
  } else if (step.kind === "poke" && st.goalHit && step.goal_reached && !pb.playing) {
    reaction = L(`${step.id}.goal_reached`, step.goal_reached);
  } else if (st.judge && !pb.playing) {
    reaction = st.judge.passed ? `${t("pip.cheer")} ${t("result.pass")}` : t("result.fail");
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
  const diffLine = shownTest && !shownTest.ok && !shownTest.error ? shownTest.first_diff : null;

  const hints = (step.hints ?? []).map((h, i) => L(`${step.id}.hints.${i}`, h));
  const nextHintIsBig = hints.length >= 3 && st.hints === hints.length - 1;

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
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_300px] grid-rows-[minmax(0,1fr)_auto] gap-3">
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <Stage
          scene={step.scene ?? lesson.steps[0].scene}
          mood={mood}
          bubble={pb.bubble ?? (lastError && !pb.playing ? "?" : null)}
          screen={pb.screen}
          target={target}
          diffLine={diffLine}
          controls={replayControls || undefined}
          showScreens={hasCode}
        >
          {step.kind === "recap" ? (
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
                  <p className="mt-1 font-semibold">{L("card.meaning", card.meaning)}</p>
                  <code className="mt-2 block rounded bg-card px-2 py-1 font-mono">{W(card.example)}</code>
                </div>
              )}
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
                  <button type="button" className="btn btn-go" disabled={busy || pb.playing} onClick={() => void runStep()} data-testid="run">
                    ▶ {busy ? t("btn.running") : t("btn.run")}
                  </button>
                )}
              </div>
            </div>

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

            {st.judge && !pb.playing && <ResultView result={st.judge} stars={step.kind === "challenge" ? st.stars : null} />}
          </section>
        )}
      </div>

      <GuidePanel
        stepLabel={t("step.count", { n: index + 1, total: lesson.steps.length })}
        text={L(`${step.id}.pip`, step.pip)}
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
              <button type="button" className="btn btn-go flex-1" onClick={onNextLesson} data-testid="next-lesson">
                {t("btn.next_lesson")} →
              </button>
            ) : (
              <button type="button" className="btn btn-go flex-1" disabled={!canNext} onClick={() => go(index + 1)} data-testid="next">
                {t("btn.next")} →
              </button>
            )}
          </>
        }
      >
        {step.kind === "predict" && (
          <div className="grid gap-2">
            {(step.choices ?? []).map((c, i) => {
              const picked = st.choice === i;
              const right = st.choice != null && i === step.answer;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={st.choice != null || busy}
                  onClick={() => {
                    update(step.id, { choice: i });
                    tick(step.mission);
                    void runStep();
                  }}
                  className={`btn justify-start font-mono ${right ? "!bg-leaf !opacity-100" : picked ? "!bg-berry-soft !opacity-100" : ""}`}
                  data-testid={`choice-${i}`}
                >
                  {W(c)}
                </button>
              );
            })}
          </div>
        )}

        {(step.kind === "fix" || step.kind === "challenge") && hints.length > 0 && (
          <div data-testid="hints">
            {st.hints > 0 && (
              <ol className="mb-2 space-y-1">
                {hints.slice(0, st.hints).map((h, i) => (
                  <li key={i} className="rounded-lg bg-sky-soft px-2 py-1 font-mono text-sm font-semibold">
                    💡 {h}
                  </li>
                ))}
              </ol>
            )}
            <div className="flex flex-wrap gap-2">
              {st.hints < hints.length && !st.passed && (
                <button
                  type="button"
                  className={`btn btn-small ${st.fails >= 3 ? "!bg-sun" : ""}`}
                  onClick={() => update(step.id, { hints: st.hints + 1 })}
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

      <Stepper kinds={lesson.steps.map((s) => s.kind)} index={index} reached={reached} onJump={go} />
    </div>
  );
}
