"use client";
// A burst of confetti over the stage, and (for challenges) big stars that pop
// in one by one. Mounted with a new `key` each time there is something to
// celebrate; it cleans itself up after a couple of seconds.

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useState } from "react";

const COLORS = ["#ffd166", "#ef6f6c", "#b5e48c", "#8fd0fa", "#b9a7f5"];

export function Celebrate({ stars }: { stars?: number | null }) {
  const reduce = useReducedMotion();
  const [on, setOn] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setOn(false), stars ? 2600 : 1800);
    return () => clearTimeout(t);
  }, [stars]);

  // Random but stable for this burst.
  const bits = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        x: (Math.random() - 0.5) * 520,
        y: -(140 + Math.random() * 180),
        fall: 160 + Math.random() * 160,
        rotate: (Math.random() - 0.5) * 720,
        color: COLORS[i % COLORS.length],
        w: 6 + Math.random() * 6,
        round: Math.random() < 0.35,
        delay: Math.random() * 0.12,
      })),
    [],
  );

  if (!on) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden>
      {!reduce &&
        bits.map((b, i) => (
          <motion.span
            key={i}
            className="absolute top-1/2 left-1/2 block"
            style={{ width: b.w, height: b.round ? b.w : b.w * 1.6, background: b.color, borderRadius: b.round ? 999 : 2 }}
            initial={{ x: 0, y: 40, opacity: 1, rotate: 0, scale: 0.6 }}
            animate={{ x: b.x, y: [40, b.y, b.y + b.fall], opacity: [1, 1, 0], rotate: b.rotate, scale: 1 }}
            transition={{ duration: 1.5, delay: b.delay, ease: "easeOut", times: [0, 0.45, 1] }}
          />
        ))}
      {stars != null && stars > 0 && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex gap-2" data-testid="star-burst">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className={`text-6xl drop-shadow-[2px_2px_0_#26241f] ${i < stars ? "text-sun" : "text-white/40"}`}
                initial={reduce ? false : { scale: 0, rotate: -30, opacity: 0 }}
                animate={{ scale: [0, 1.35, 1], rotate: 0, opacity: 1 }}
                transition={{ delay: 0.15 + i * 0.22, duration: 0.45 }}
              >
                ★
              </motion.span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
