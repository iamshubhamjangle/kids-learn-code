// Read-aloud. Uses pre-generated Polly clips when `npm run tts` has made them
// (public/audio/<lang>/), otherwise the browser's built-in speech.
// Code symbols are said as words (voice.json `symbols`: " -> "quote mark"), and
// onWord(charIndex) reports positions in the *display* text, so the guide panel
// can highlight the word being spoken.

import { hash, toDisplay, toSpeech } from "./shared.mjs";
import type { Voice } from "./i18n";

type Manifest = { voice: string; files: Record<string, true> };
const manifests = new Map<string, Promise<Manifest | null>>();
let current: { stop: () => void } | null = null;
// Bumped on every stop, so a speak() call that was still loading when it was
// stopped (or replaced by a newer one) knows not to start talking.
let generation = 0;

// Browsers load their voices after the page does, so keep the list fresh.
let voices: SpeechSynthesisVoice[] = [];
if (typeof speechSynthesis !== "undefined") {
  const load = () => (voices = speechSynthesis.getVoices());
  load();
  speechSynthesis.addEventListener?.("voiceschanged", load);
}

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

/** True once the page may play sound: browsers block audio until the child has clicked or pressed a key. */
export function canSpeak(): boolean {
  if (typeof navigator === "undefined" || !("userActivation" in navigator)) return true;
  return navigator.userActivation.hasBeenActive;
}

export function stopSpeaking() {
  generation++;
  const c = current;
  current = null;
  c?.stop();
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
  const mine = generation;
  const said = toSpeech(text, voice?.symbols);
  const shown = (spokenIndex: number) => toDisplay(said.map, spokenIndex);
  // onEnd fires exactly once, whether the speech finished, failed or was stopped.
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    opts.onEnd?.();
  };

  const m = await manifest(lang);
  if (mine !== generation) return end(); // stopped or replaced while loading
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
      for (const mk of marks) if (mk.t <= ms) last = byteToChar(said.text, mk.start);
      if (last >= 0) opts.onWord?.(shown(last));
    };
    audio.onended = end;
    current = {
      stop: () => {
        audio.pause();
        end();
      },
    };
    await audio.play().catch(end);
    return;
  }
  if (typeof speechSynthesis === "undefined") return end();
  const u = new SpeechSynthesisUtterance(said.text);
  u.lang = voice?.browser.lang ?? lang;
  u.rate = voice?.browser.rate ?? 0.9;
  u.pitch = voice?.browser.pitch ?? 1;
  const match = voices.find((v) => v.lang === u.lang) ?? voices.find((v) => v.lang.startsWith(lang));
  if (match) u.voice = match;
  u.onboundary = (e) => opts.onWord?.(shown(e.charIndex));
  u.onend = end;
  u.onerror = end;
  current = {
    stop: () => {
      speechSynthesis.cancel();
      end();
    },
  };
  speechSynthesis.speak(u);
}
