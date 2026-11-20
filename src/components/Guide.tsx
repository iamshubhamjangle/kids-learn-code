"use client";
// The right-hand panel: Pip's words (with a small speaker icon to hear them),
// the mission, step controls and Back/Next.

import { useEffect, useState, type ReactNode } from "react";
import { useLocale } from "@/lib/i18n";
import { speak, stopSpeaking } from "@/lib/speech";

export function SpokenText({ text, autoRead, size = "lg" }: { text: string; autoRead: boolean; size?: "lg" | "md" }) {
  const { lang, voice, t } = useLocale();
  const [at, setAt] = useState<number | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const start = () => {
    setSpeaking(true);
    void speak(text, lang, voice, {
      onWord: (i) => setAt(i),
      onEnd: () => {
        setSpeaking(false);
        setAt(null);
      },
    });
  };

  useEffect(() => {
    setAt(null);
    if (autoRead) start();
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, autoRead]);

  // Split into words so the spoken one can light up.
  const parts: { word: string; start: number }[] = [];
  text.replace(/\S+\s*/g, (m, offset: number) => {
    parts.push({ word: m, start: offset });
    return m;
  });
  const lit = at == null ? -1 : parts.findLastIndex((p) => p.start <= at);

  return (
    <p className={`${size === "lg" ? "text-[1.15rem]" : "text-base"} leading-snug font-bold`} data-testid="pip-says">
      {parts.map((p, i) => (
        <span key={i} className={i === lit ? "spoken" : ""}>
          {p.word}
        </span>
      ))}
      <button
        type="button"
        className="ml-1 inline-grid h-7 w-7 place-items-center rounded-full align-middle text-base hover:bg-soft"
        onClick={() => {
          if (speaking) {
            stopSpeaking();
            setSpeaking(false);
            setAt(null);
          } else start();
        }}
        title={speaking ? t("btn.stop") : t("btn.read")}
        aria-label={speaking ? t("btn.stop") : t("btn.read")}
      >
        {speaking ? "⏹" : "🔊"}
      </button>
    </p>
  );
}

export function GuidePanel({
  stepLabel,
  text,
  reaction,
  autoRead,
  mission,
  missionDone,
  children,
  footer,
}: {
  stepLabel: string;
  text: string;
  reaction?: string | null;
  autoRead: boolean;
  mission: string[];
  missionDone: boolean[];
  children?: ReactNode;
  footer: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <aside className="flex min-h-0 flex-col rounded-2xl border-2 border-ink bg-card" aria-label="Guide">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        <div className="text-xs font-extrabold tracking-wide text-muted uppercase">{stepLabel}</div>
        <SpokenText text={text} autoRead={autoRead} />
        {reaction && (
          <div className="rounded-xl border-2 border-ink bg-sun/60 px-3 py-2" data-testid="pip-reaction">
            <SpokenText text={reaction} autoRead={autoRead} size="md" />
          </div>
        )}
        {children}
        {mission.length > 0 && (
          <div className="mt-auto">
            <h3 className="mb-1 text-sm font-extrabold">{t("mission.title")}</h3>
            <ul className="space-y-1">
              {mission.map((m, i) => (
                <li key={i} className="flex items-center gap-2 text-sm font-semibold">
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 border-ink text-xs ${missionDone[i] ? "bg-leaf" : "bg-card"}`}
                    aria-label={missionDone[i] ? "done" : "not done"}
                  >
                    {missionDone[i] ? "✓" : ""}
                  </span>
                  {m}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="flex gap-2 border-t-2 border-soft p-3">{footer}</div>
    </aside>
  );
}
