"use client";
// Pip's computer. Whatever the code prints shows up on its screen, so each
// lesson is about fixing Pip's computer. The lid swings open when it appears,
// and the screen glitches while the code has an error.

import { motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * One line on a screen. The marked line is tinted; `chars` lights up the exact
 * letters that are different from the target (see lib/diff.ts).
 */
export function ScreenLine({ text, marked, chars }: { text: string; marked: boolean; chars?: boolean[] | null }) {
  const letters = Array.from(text);
  const lit = marked && chars && chars.some(Boolean);
  return (
    <div className={`min-h-6 rounded px-1 whitespace-pre ${marked ? (lit ? "bg-berry/35" : "bg-berry/70") : ""}`}>
      {lit ? letters.map((ch, k) => (chars[k] ? <span key={k} className="diff-char">{ch}</span> : ch)) : text}
    </div>
  );
}

export function Computer({
  lines,
  placeholder,
  mark = null,
  markChars = null,
  glitch = false,
  show = true,
  stand,
}: {
  lines: string[];
  placeholder?: string;
  mark?: number | null;
  /** letters to light up on the marked line */
  markChars?: boolean[] | null;
  glitch?: boolean;
  /** false keeps it hidden with the lid shut (used by the crash intro) */
  show?: boolean;
  /** something for the computer to sit on, like the shop counter */
  stand?: ReactNode;
}) {
  const screen = useRef<HTMLDivElement>(null);
  // Keep the newest line in view.
  useEffect(() => {
    if (screen.current) screen.current.scrollTop = screen.current.scrollHeight;
  }, [lines.length]);
  const rows = Math.max(lines.length, 2);

  return (
    <motion.div
      className="flex shrink-0 flex-col items-center"
      initial={false}
      animate={show ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 30, scale: 0.7 }}
      transition={{ type: "spring", stiffness: 260, damping: 18 }}
      data-testid="computer"
    >
      <div style={{ perspective: 700 }}>
        {/* lid */}
        <motion.div
          className="relative rounded-t-2xl border-2 border-ink bg-[#3b4266] p-2"
          style={{ transformOrigin: "50% 100%" }}
          initial={{ rotateX: 88 }}
          animate={{ rotateX: show ? 0 : 88 }}
          transition={{ duration: 0.6, delay: show ? 0.35 : 0, ease: [0.3, 1.5, 0.5, 1] }}
        >
          <span className="absolute top-[3px] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-sky" />
          <div
            ref={screen}
            className={`screen h-[116px] w-[232px] overflow-y-auto p-2 text-[16px] leading-6 ${glitch ? "screen-glitch" : ""}`}
            data-testid="pip-screen"
            role="status"
          >
            {lines.length === 0 && glitch ? (
              <span className="text-2xl font-bold tracking-[0.3em] text-berry">? ? ?</span>
            ) : lines.length === 0 ? (
              <span className="font-sans text-sm text-white/60">
                {placeholder} <span className="cursor-blink font-mono">▌</span>
              </span>
            ) : (
              Array.from({ length: rows }, (_, i) => <ScreenLine key={i} text={lines[i] ?? ""} marked={mark === i} chars={mark === i ? markChars : null} />)
            )}
          </div>
          {glitch && (
            <span className="absolute -top-3 -right-3 grid h-7 w-7 place-items-center rounded-full border-2 border-ink bg-berry text-sm font-extrabold">
              !
            </span>
          )}
        </motion.div>
      </div>
      {/* base */}
      <div className="relative h-3.5 w-[272px] rounded-b-xl border-2 border-ink bg-[#c9cfdd]">
        <span className="absolute top-0 left-1/2 h-1.5 w-12 -translate-x-1/2 rounded-b-md bg-ink/25" />
      </div>
      {stand}
    </motion.div>
  );
}
