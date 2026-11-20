"use client";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { Pip, type Mood } from "./Pip";
import { Scene } from "./Scene";
import { useLocale } from "@/lib/i18n";

export function Stage({
  scene,
  mood,
  bubble,
  screen,
  target,
  diffLine,
  controls,
  showScreens = true,
  children,
}: {
  scene?: string;
  mood: Mood;
  bubble: string | null;
  screen: string[];
  target?: string[] | null;
  diffLine?: number | null;
  controls?: ReactNode;
  showScreens?: boolean;
  children?: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <section className="relative min-h-[200px] flex-1 overflow-hidden rounded-2xl border-2 border-ink" aria-label="Stage">
      <Scene name={scene} />
      {controls && <div className="absolute top-2 right-2 z-20 flex gap-1.5">{controls}</div>}

      {children ? (
        <div className="relative z-10 flex h-full items-center justify-center overflow-y-auto p-4">{children}</div>
      ) : (
        <div className="relative z-10 flex h-full items-end gap-4 px-5 pb-3">
          <div className="relative flex shrink-0 items-end">
            <Pip mood={mood} size={120} />
            <AnimatePresence mode="wait">
              {bubble !== null && (
                <motion.div
                  key={bubble + screen.length}
                  initial={{ scale: 0.4, opacity: 0, x: -10 }}
                  animate={{ scale: 1, opacity: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="absolute bottom-[100px] left-[104px] w-max max-w-[260px] rounded-2xl border-2 border-ink bg-card px-4 py-1.5 font-mono text-2xl font-bold whitespace-pre-wrap shadow-[3px_3px_0_#26241f]"
                  role="status"
                >
                  {bubble === "" ? " " : bubble}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {showScreens && (
            <div className="ml-auto flex gap-3">
              <ScreenBox title={t("stage.screen")} lines={screen} placeholder={t("stage.empty")} mark={diffLine ?? null} />
              {target && <ScreenBox title={t("result.target")} lines={target} mark={diffLine ?? null} target />}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ScreenBox({ title, lines, placeholder, mark, target }: { title: string; lines: string[]; placeholder?: string; mark: number | null; target?: boolean }) {
  const rows = Math.max(lines.length, 2);
  return (
    <div className="w-[180px]">
      <div className="mb-1 inline-block rounded-md bg-card/90 px-2 text-xs font-extrabold tracking-wide uppercase">{title}</div>
      <div
        className={`screen max-h-[150px] min-h-[72px] overflow-y-auto p-2 text-[15px] leading-6 ${target ? "!bg-[#24402a]" : ""}`}
        data-testid={target ? "target-screen" : "pip-screen"}
      >
        {lines.length === 0 && placeholder ? (
          <span className="font-sans text-sm text-white/60">{placeholder}</span>
        ) : (
          Array.from({ length: rows }, (_, i) => (
            <div key={i} className={`min-h-6 rounded px-1 whitespace-pre ${mark === i ? "bg-berry/70" : ""}`}>
              {lines[i] ?? ""}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
