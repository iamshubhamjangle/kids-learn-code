"use client";
// The frame: top bar (docked top) and world map (docked left).

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import type { Course } from "@/lib/types";
import type { Progress } from "@/lib/progress";
import { useLocale } from "@/lib/i18n";

export function TopBar({ stars, autoRead, onAutoRead }: { stars: number; autoRead: boolean; onAutoRead: (v: boolean) => void }) {
  const { t } = useLocale();
  // Bounce the star counter when stars are added (not when the page first loads).
  const firstStars = useRef(stars);
  const grew = stars > firstStars.current;
  return (
    <header className="col-span-2 flex items-center gap-3 border-b-2 border-ink bg-card px-4">
      <span className="grid h-8 w-8 place-items-center rounded-lg border-2 border-ink bg-sky text-base font-extrabold">P</span>
      <span className="text-lg font-extrabold">{t("app.name")}</span>
      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => onAutoRead(!autoRead)}
          className={`grid h-9 w-9 place-items-center rounded-lg border-2 border-ink text-lg ${autoRead ? "bg-sun" : "bg-card"}`}
          title={autoRead ? t("read.auto_on") : t("read.auto_off")}
          aria-label={t("read.auto")}
          aria-pressed={autoRead}
          data-testid="auto-read"
        >
          {autoRead ? "🔊" : "🔈"}
        </button>
        <motion.span
          key={stars}
          className="chip h-9 !bg-sun px-3 text-base"
          data-testid="star-count"
          title={t("top.stars", { n: stars })}
          initial={grew ? { scale: 1.8, rotate: -12 } : false}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 12, delay: 0.4 }}
        >
          ★ {stars}
        </motion.span>
      </div>
    </header>
  );
}

export function WorldMap({
  course,
  progress,
  current,
  onPick,
}: {
  course: Course;
  progress: Progress;
  current: string;
  onPick: (id: string) => void;
}) {
  const { t, course: names } = useLocale();
  const currentWorld = course.worlds.find((w) => w.lessons.some((l) => l.id === current))?.id;
  const [open, setOpen] = useState<number | undefined>(currentWorld);
  // Opening a lesson opens its world.
  useEffect(() => setOpen(currentWorld), [currentWorld]);
  const shown = open ?? currentWorld;

  return (
    <aside className="min-h-0 overflow-y-auto border-r-2 border-ink bg-card px-2 py-3" aria-label={t("map.title")}>
      <ol className="space-y-1">
        {course.worlds.map((w) => {
          const isOpen = w.id === shown;
          const done = w.lessons.filter((l) => l.id && progress.lessons[l.id]?.done).length;
          return (
            <li key={w.id}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? -1 : w.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left font-extrabold ${isOpen ? "bg-sky-soft" : "hover:bg-soft"}`}
                aria-expanded={isOpen}
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 border-ink bg-card text-xs">{w.id}</span>
                <span className="flex-1 truncate">{names[`world.${w.id}`]}</span>
                <span className="text-xs font-bold text-muted">
                  {done}/{w.lessons.length}
                </span>
              </button>
              {isOpen && (
                <ol className="mt-1 mb-2 ml-4 space-y-0.5 border-l-2 border-soft pl-2">
                  {w.lessons.map((l) => {
                    const name = names[`world.${w.id}.lesson.${l.index}`];
                    if (!l.id)
                      return (
                        <li key={l.index} className="truncate px-2 py-0.5 text-sm text-muted" title={t("map.soon")}>
                          🔒 {name}
                        </li>
                      );
                    const stars = progress.lessons[l.id]?.stars ?? 0;
                    return (
                      <li key={l.index}>
                        <button
                          type="button"
                          onClick={() => onPick(l.id!)}
                          className={`flex w-full items-center gap-1 rounded-md px-2 py-1 text-left text-sm font-bold ${
                            l.id === current ? "bg-leaf" : "hover:bg-soft"
                          }`}
                          aria-current={l.id === current ? "page" : undefined}
                        >
                          <span className="flex-1 truncate">{name}</span>
                          <span className="shrink-0 text-xs text-[#b07d00]" aria-label={t("map.stars", { n: stars })}>
                            {"★".repeat(stars)}
                            <span className="opacity-30">{"★".repeat(3 - stars)}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
