"use client";
// Every child-facing word comes from locales/<lang>/*.json. A missing string
// falls back to English; a translated entry can be a plain string or
// { "text": "...", "source_hash": "..." } (the hash marks stale translations).

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { fill } from "./errors";

type Strings = Record<string, string>;
export interface Voice {
  polly: { voice: string; engine: string; language_code: string };
  browser: { lang: string; rate: number; pitch: number };
  /** How to say code symbols aloud, e.g. { "\"": "quote mark" } */
  symbols?: Record<string, string>;
}

interface Locale {
  lang: string;
  ui: Strings;
  errors: Strings;
  course: Strings;
  voice: Voice;
  t: (key: string, vars?: Record<string, string | number>) => string;
  setLang: (lang: string) => void;
}

const LocaleContext = createContext<Locale | null>(null);

async function getJson<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url);
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

function flatten(obj: Record<string, unknown>): Strings {
  const out: Strings = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "string") out[k] = v;
    else if (v && typeof v === "object" && typeof (v as { text?: unknown }).text === "string") out[k] = (v as { text: string }).text;
  }
  return out;
}

/** English first, then the chosen language on top. */
export async function loadStrings(lang: string, file: string): Promise<Strings> {
  const en = flatten(await getJson(`/locales/en/${file}`, {}));
  if (lang === "en") return en;
  return { ...en, ...flatten(await getJson(`/locales/${lang}/${file}`, {})) };
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState("en");
  const [data, setData] = useState<Omit<Locale, "t" | "setLang" | "lang"> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [ui, errors, course] = await Promise.all([
        loadStrings(lang, "ui.json"),
        loadStrings(lang, "errors.json"),
        loadStrings(lang, "course.json"),
      ]);
      const voice = await getJson<Voice | null>(`/locales/${lang}/voice.json`, null) ?? (await getJson<Voice>(`/locales/en/voice.json`, null as unknown as Voice));
      if (!cancelled) setData({ ui, errors, course, voice });
    })();
    return () => {
      cancelled = true;
    };
  }, [lang]);

  if (!data) return null;
  const t = (key: string, vars?: Record<string, string | number>) => fill(data.ui[key] ?? key, vars ?? {});
  return <LocaleContext.Provider value={{ lang, ...data, t, setLang }}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale outside LocaleProvider");
  return ctx;
}
