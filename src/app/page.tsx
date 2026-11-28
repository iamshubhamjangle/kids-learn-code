"use client";
// App shell: one screen, no page scroll.
//   [ top bar                         ]
//   [ world map | lesson              ]

import { useEffect, useMemo, useState } from "react";
import { LocaleProvider, loadStrings, useLocale } from "@/lib/i18n";
import { loadProgress, saveProgress, totalStars, type Progress } from "@/lib/progress";
import type { Course, Lesson } from "@/lib/types";
import { TopBar, WorldMap } from "@/components/Chrome";
import { LessonPlayer } from "@/components/LessonPlayer";
import { Pip } from "@/components/Pip";
import { canSpeak } from "@/lib/speech";

export default function Home() {
  return (
    <LocaleProvider>
      <App />
    </LocaleProvider>
  );
}

function App() {
  const { lang, t } = useLocale();
  const [course, setCourse] = useState<Course | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [strings, setStrings] = useState<Record<string, string>>({});
  // Browsers only allow sound after the child has clicked something.
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const p = loadProgress();
    setProgress(p);
    setStarted(canSpeak());
    fetch("/content/course.json")
      .then((r) => r.json())
      .then((c: Course) => {
        setCourse(c);
        const playable = c.worlds.flatMap((w) => w.lessons.filter((l) => l.id).map((l) => l.id!));
        const fromHash = location.hash.slice(1);
        setLessonId(playable.includes(fromHash) ? fromHash : (playable.find((id) => !p.lessons[id]?.done) ?? playable[0]));
      });
  }, []);

  // Links like #w1-l1-pip-wakes-up open that lesson.
  useEffect(() => {
    if (!course) return;
    const onHash = () => {
      const id = location.hash.slice(1);
      if (course.worlds.some((w) => w.lessons.some((l) => l.id === id))) setLessonId(id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [course]);

  useEffect(() => {
    if (!lessonId) return;
    history.replaceState(null, "", `#${lessonId}`);
    Promise.all([fetch(`/content/lessons/${lessonId}.json`).then((r) => r.json()), loadStrings(lang, `lessons/${lessonId}.json`)]).then(
      ([l, s]) => {
        setLesson(l);
        setStrings(s);
      },
    );
  }, [lessonId, lang]);

  const playable = useMemo(() => course?.worlds.flatMap((w) => w.lessons.filter((l) => l.id).map((l) => l.id!)) ?? [], [course]);

  if (!course || !progress) return null;

  return (
    <div className="grid h-dvh grid-cols-[232px_minmax(0,1fr)] grid-rows-[52px_minmax(0,1fr)] overflow-hidden">
      <TopBar
        stars={totalStars(progress)}
        autoRead={progress.autoRead}
        onAutoRead={(autoRead) => {
          const next = { ...progress, autoRead };
          setProgress(next);
          saveProgress(next);
        }}
      />
      <WorldMap course={course} progress={progress} current={lessonId ?? ""} onPick={setLessonId} />
      <main className="min-h-0 min-w-0 p-3">
        {!started && progress.autoRead && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-paper/90" data-testid="start">
            <div className="panel flex flex-col items-center gap-3 px-10 py-8 text-center">
              <Pip mood="wave" size={120} />
              <h1 className="text-3xl font-extrabold">{t("start.title")}</h1>
              <p className="max-w-xs text-lg font-bold">{t("start.text")}</p>
              <button type="button" className="btn btn-go btn-big nudge mt-2" onClick={() => setStarted(true)} autoFocus>
                ▶ {t("start.go")}
              </button>
            </div>
          </div>
        )}
        {lesson && lesson.id === lessonId && (started || !progress.autoRead) && (
          <LessonPlayer
            key={lesson.id + lang}
            lesson={lesson}
            strings={strings}
            autoRead={progress.autoRead}
            onComplete={({ stars, parked, card }) => {
              setProgress((p) => {
                if (!p) return p;
                const prev = p.lessons[lesson.id];
                const next: Progress = {
                  ...p,
                  lessons: { ...p.lessons, [lesson.id]: { stars: Math.max(stars, prev?.stars ?? 0), done: true, parked } },
                  cards: card && !p.cards.includes(card) ? [...p.cards, card] : p.cards,
                };
                saveProgress(next);
                return next;
              });
            }}
            onNextLesson={() => {
              const i = playable.indexOf(lesson.id);
              setLessonId(playable[(i + 1) % playable.length]);
            }}
          />
        )}
      </main>
    </div>
  );
}
