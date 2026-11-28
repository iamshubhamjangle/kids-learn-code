"use client";
// The right-hand panel: Pip's words (with a small speaker icon to hear them),
// the mission, step controls and Back/Next. Everything a child might need to
// hear has a speaker, because the youngest Pipnauts can't read yet.

import { useEffect, useState, type ReactNode } from "react";
import { useLocale } from "@/lib/i18n";
import { speak, stopSpeaking } from "@/lib/speech";

/** Speak `text`, tracking whether it is still being spoken and which word. */
function useSpeech(text: string) {
  const { lang, voice } = useLocale();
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
  const toggle = () => {
    if (speaking) stopSpeaking();
    else start();
  };
  return { at, speaking, start, toggle, setAt };
}

/** A round speaker button that reads `text` aloud (or stops it). */
export function SpeakButton({ text, className = "" }: { text: string; className?: string }) {
  const { t } = useLocale();
  const { speaking, toggle } = useSpeech(text);
  return (
    <button
      type="button"
      className={`inline-grid h-7 w-7 shrink-0 place-items-center rounded-full align-middle text-base hover:bg-soft ${className}`}
      onClick={toggle}
      title={speaking ? t("btn.stop") : t("btn.read")}
      aria-label={speaking ? t("btn.stop") : t("btn.read")}
    >
      {speaking ? "⏹" : "🔊"}
    </button>
  );
}

/**
 * Text Pip says, with the spoken word lit up. With `autoRead` it is read as
 * soon as it appears. `extra` is read after the text but not shown (e.g. the
 * answer choices, which are shown as buttons).
 */
export function SpokenText({
  text,
  extra,
  autoRead,
  size = "lg",
  mono = false,
}: {
  text: string;
  extra?: string;
  autoRead: boolean;
  size?: "lg" | "md" | "sm";
  mono?: boolean;
}) {
  const said = extra ? `${text} ${extra}` : text;
  const { at, speaking, start, toggle, setAt } = useSpeech(said);
  const { t } = useLocale();

  useEffect(() => {
    setAt(null);
    if (autoRead) start();
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [said, autoRead]);

  // Split into words so the spoken one can light up.
  const parts: { word: string; start: number }[] = [];
  text.replace(/\S+\s*/g, (m, offset: number) => {
    parts.push({ word: m, start: offset });
    return m;
  });
  const lit = at == null || at >= text.length ? -1 : parts.findLastIndex((p) => p.start <= at);
  const sizeClass = size === "lg" ? "text-[1.15rem] font-bold" : size === "md" ? "text-base font-bold" : "text-sm font-semibold";

  return (
    <p className={`${sizeClass} leading-snug ${mono ? "font-mono" : ""}`} data-testid="pip-says">
      {parts.map((p, i) => (
        <span key={i} className={i === lit ? "spoken" : ""}>
          {p.word}
        </span>
      ))}
      <button
        type="button"
        className="ml-1 inline-grid h-7 w-7 place-items-center rounded-full align-middle text-base hover:bg-soft"
        onClick={toggle}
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
  extra,
  reaction,
  autoRead,
  mission,
  missionDone,
  children,
  footer,
}: {
  stepLabel: string;
  text: string;
  extra?: string;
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
        <SpokenText text={text} extra={extra} autoRead={autoRead} />
        {reaction && (
          <div className="rounded-xl border-2 border-ink bg-sun/60 px-3 py-2" data-testid="pip-reaction">
            <SpokenText text={reaction} autoRead={autoRead} size="md" />
          </div>
        )}
        {children}
        {mission.length > 0 && (
          <div className="mt-auto">
            <h3 className="mb-1 flex items-center gap-1 text-sm font-extrabold">
              {t("mission.title")}
              <SpeakButton text={`${t("mission.title")}. ${mission.join(". ")}.`} className="!h-6 !w-6 !text-sm" />
            </h3>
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
