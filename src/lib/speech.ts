// Read-aloud. Uses pre-generated Polly clips when `npm run tts` has made them
// (public/audio/<lang>/), otherwise the browser's built-in speech.
// onWord(charIndex) lets the guide panel highlight the word being spoken.

import { hash } from "./shared.mjs";
import type { Voice } from "./i18n";

type Manifest = { voice: string; files: Record<string, true> };
const manifests = new Map<string, Promise<Manifest | null>>();
let current: { stop: () => void } | null = null;

function manifest(lang: string): Promise<Manifest | null> {
  if (!manifests.has(lang)) {
    manifests.set(
      lang,
      fetch(`/audio/${lang}/manifest.json`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    );
  }
  return manifests.get(lang)!;
}

export function stopSpeaking() {
  current?.stop();
  current = null;
}

/** Polly speech marks count UTF-8 bytes; convert to JS string positions. */
function byteToChar(text: string, byte: number): number {
  const enc = new TextEncoder();
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    if (bytes >= byte) return i;
    bytes += enc.encode(text[i]).length;
  }
  return text.length;
}

export async function speak(
  text: string,
  lang: string,
  voice: Voice | undefined,
  opts: { onWord?: (charIndex: number) => void; onEnd?: () => void } = {},
) {
  stopSpeaking();
  const m = await manifest(lang);
  const id = voice ? hash(`${lang}|${voice.polly.voice}|${text}`) : "";
  if (m && m.files[id]) {
    const audio = new Audio(`/audio/${lang}/${id}.mp3`);
    let marks: { t: number; start: number }[] = [];
    fetch(`/audio/${lang}/${id}.marks.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((j) => (marks = j))
      .catch(() => {});
    audio.ontimeupdate = () => {
      const ms = audio.currentTime * 1000;
      let last = -1;
      for (const mk of marks) if (mk.t <= ms) last = byteToChar(text, mk.start);
      if (last >= 0) opts.onWord?.(last);
    };
    audio.onended = () => opts.onEnd?.();
    current = { stop: () => audio.pause() };
    await audio.play().catch(() => opts.onEnd?.());
    return;
  }
  if (typeof speechSynthesis === "undefined") {
    opts.onEnd?.();
    return;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice?.browser.lang ?? lang;
  u.rate = voice?.browser.rate ?? 0.9;
  u.pitch = voice?.browser.pitch ?? 1;
  const match = speechSynthesis.getVoices().find((v) => v.lang === u.lang) ?? speechSynthesis.getVoices().find((v) => v.lang.startsWith(lang));
  if (match) u.voice = match;
  u.onboundary = (e) => opts.onWord?.(e.charIndex);
  u.onend = () => opts.onEnd?.();
  u.onerror = () => opts.onEnd?.();
  current = { stop: () => speechSynthesis.cancel() };
  speechSynthesis.speak(u);
}
