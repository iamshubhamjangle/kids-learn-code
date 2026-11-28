"use client";
// The stage: the scene, Pip, and Pip's computer (where the code's output
// shows up), plus the target screen on fix and challenge steps.
// With `intro`, it first plays the crash: the satellite falls and crashes,
// Pip tumbles out, then pulls out the computer and opens it.

import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pip, type Mood } from "./Pip";
import { Scene, ShopCounter, type CrashState } from "./Scene";
import { Computer, ScreenLine } from "./Computer";
import { Celebrate } from "./Celebrate";
import { useLocale } from "@/lib/i18n";

type Phase = "fall" | "impact" | "tumble" | "computer" | "done";
// When each phase starts, in ms from the start of the intro.
const TIMELINE: [Phase, number][] = [
  ["impact", 1300],
  ["tumble", 1900],
  ["computer", 3000],
  ["done", 4100],
];

export function Stage({
  scene,
  intro = false,
  onIntroDone,
  mood,
  glitch = false,
  screen,
  placeholder,
  target,
  diffLine,
  screenChars,
  targetChars,
  bubble,
  celebrate = 0,
  celebrateStars,
  controls,
  children,
}: {
  scene?: string;
  intro?: boolean;
  onIntroDone?: () => void;
  mood: Mood;
  glitch?: boolean;
  screen: string[];
  placeholder?: string;
  target?: string[] | null;
  diffLine?: number | null;
  /** letters to light up on the marked line of Pip's screen / the target screen */
  screenChars?: boolean[] | null;
  targetChars?: boolean[] | null;
  /** what Pip is saying: the last printed line, in a speech bubble */
  bubble?: string | null;
  /** bump to throw confetti; celebrateStars also pops big stars */
  celebrate?: number;
  celebrateStars?: number | null;
  controls?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useLocale();
  const [phase, setPhase] = useState<Phase>(intro ? "fall" : "done");
  const done = useRef(onIntroDone);
  done.current = onIntroDone;

  useEffect(() => {
    if (!intro) {
      setPhase("done");
      return;
    }
    setPhase("fall");
    const timers = TIMELINE.map(([p, at]) =>
      setTimeout(() => {
        setPhase(p);
        if (p === "done") done.current?.();
      }, at),
    );
    return () => timers.forEach(clearTimeout);
  }, [intro]);

  const crash: CrashState = phase === "fall" ? "falling" : phase === "impact" ? "impact" : "rest";
  const pipMood: Mood = phase === "tumble" ? "confused" : phase === "computer" ? "happy" : mood;
  const pipHidden = phase === "fall" || phase === "impact";

  return (
    <motion.section
      className="relative min-h-[200px] flex-1 overflow-hidden rounded-2xl border-2 border-ink"
      aria-label="Stage"
      animate={phase === "impact" ? { x: [0, -8, 8, -5, 5, -2, 0], y: [0, 4, -3, 2, -1, 0] } : { x: 0, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <Scene name={scene} crash={crash} />
      {controls && <div className="absolute top-2 right-2 z-20 flex gap-1.5">{controls}</div>}

      {children ? (
        <div className="relative z-10 flex h-full items-center justify-center overflow-y-auto p-4">{children}</div>
      ) : (
        <div className="relative z-10 flex h-full items-end gap-3 px-5 pb-3">
          {/* Pip; in the intro, Pip tumbles out of the crashed satellite */}
          <motion.div
            className="relative shrink-0"
            initial={false}
            animate={
              phase === "tumble"
                ? { x: [420, 220, 0], y: [-10, -200, 0], rotate: [0, -250, -360], opacity: [1, 1, 1] }
                : { x: 0, y: 0, rotate: 0, opacity: pipHidden ? 0 : 1 }
            }
            transition={phase === "tumble" ? { duration: 1, times: [0, 0.5, 1], ease: "easeOut" } : { duration: 0 }}
          >
            {bubble && phase === "done" && (
              <motion.div
                key={bubble}
                className="absolute bottom-full left-0 z-10 mb-1 max-w-[220px] rounded-2xl border-2 border-ink bg-card px-3 py-1 font-mono text-[15px] font-bold whitespace-pre shadow-[2px_2px_0_#26241f]"
                initial={{ scale: 0.6, opacity: 0, y: 6 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}
                data-testid="pip-bubble"
              >
                <span className="block truncate">{bubble}</span>
                <span className="absolute -bottom-[9px] left-5 h-4 w-4 rotate-45 border-r-2 border-b-2 border-ink bg-card" />
              </motion.div>
            )}
            <Pip mood={pipMood} size={120} />
          </motion.div>

          <Computer
            lines={screen}
            placeholder={placeholder}
            mark={diffLine ?? null}
            markChars={screenChars ?? null}
            glitch={glitch}
            show={phase === "computer" || phase === "done"}
            stand={scene === "shop-apples" ? <ShopCounter /> : undefined}
          />

          {target && (
            <div className="ml-auto">
              <ScreenBox title={t("result.target")} lines={target} mark={diffLine ?? null} chars={targetChars ?? null} />
            </div>
          )}
        </div>
      )}
      {celebrate > 0 && <Celebrate key={celebrate} stars={celebrateStars} />}
    </motion.section>
  );
}

function ScreenBox({ title, lines, mark, chars }: { title: string; lines: string[]; mark: number | null; chars: boolean[] | null }) {
  const rows = Math.max(lines.length, 2);
  return (
    <div className="w-[180px]">
      <div className="mb-1 inline-block rounded-md bg-card/90 px-2 text-xs font-extrabold tracking-wide uppercase">{title}</div>
      <div className="screen max-h-[150px] min-h-[72px] overflow-y-auto !bg-[#24402a] p-2 text-[15px] leading-6" data-testid="target-screen">
        {Array.from({ length: rows }, (_, i) => (
          <ScreenLine key={i} text={lines[i] ?? ""} marked={mark === i} chars={mark === i ? chars : null} />
        ))}
      </div>
    </div>
  );
}
