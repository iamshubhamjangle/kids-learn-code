// Generate read-aloud audio with Amazon Polly, once per string and language.
//
//   npm run tts            -> every language in locales/
//   npm run tts -- en      -> just English
//
// Needs AWS credentials in the environment (AWS_PROFILE or AWS_ACCESS_KEY_ID/
// AWS_SECRET_ACCESS_KEY, and AWS_REGION, e.g. us-east-1 for neural voices).
// Files go to public/audio/<lang>/<hash>.mp3 plus <hash>.marks.json (word
// timings for highlighting). A string is only synthesised again when its text
// or the voice changes. Without audio files the app falls back to the
// browser's built-in speech, so this step is optional.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { hash, fillWords, toSpeech } from "../src/lib/shared.mjs";

const ROOT = process.cwd();
const only = process.argv[2];

let Polly;
try {
  Polly = await import("@aws-sdk/client-polly");
} catch {
  console.error("Install the Polly client first: npm install @aws-sdk/client-polly");
  process.exit(1);
}
const client = new Polly.PollyClient({});

/** Every string Pip says aloud in one language, with {{words}} filled in. */
function spokenStrings(lang) {
  const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});
  const text = (v) => (typeof v === "object" && v ? v.text : v);
  const out = new Set();
  const lessonsDir = join(ROOT, "locales/en/lessons");
  for (const f of readdirSync(lessonsDir)) {
    const en = read(join(lessonsDir, f));
    const tr = lang === "en" ? {} : read(join(ROOT, "locales", lang, "lessons", f));
    const merged = { ...en, ...Object.fromEntries(Object.entries(tr).map(([k, v]) => [k, text(v)])) };
    const words = Object.fromEntries(
      Object.entries(merged).filter(([k]) => k.startsWith("words.")).map(([k, v]) => [k.slice(6), v]),
    );
    for (const [k, v] of Object.entries(merged)) {
      if (k.startsWith("words.") || k === "title") continue;
      out.add(fillWords(v, words));
    }
  }
  const errs = { ...read(join(ROOT, "locales/en/errors.json")), ...read(join(ROOT, "locales", lang, "errors.json")) };
  for (const v of Object.values(errs)) if (!/\{\w+\}/.test(text(v))) out.add(text(v));
  // App lines Pip says (ui.json keys starting with "say."), when they have no {placeholders}.
  const ui = { ...read(join(ROOT, "locales/en/ui.json")), ...read(join(ROOT, "locales", lang, "ui.json")) };
  for (const [k, v] of Object.entries(ui)) if (k.startsWith("say.") && !/\{\w+\}/.test(text(v))) out.add(text(v));
  return [...out];
}

async function synth(params) {
  const res = await client.send(new Polly.SynthesizeSpeechCommand(params));
  return Buffer.from(await res.AudioStream.transformToByteArray());
}

for (const lang of readdirSync(join(ROOT, "locales"))) {
  if (only && lang !== only) continue;
  if (!statSync(join(ROOT, "locales", lang)).isDirectory()) continue;
  const voiceFile = join(ROOT, "locales", lang, "voice.json");
  if (!existsSync(voiceFile)) {
    console.warn(`[tts] ${lang}: no voice.json, skipping`);
    continue;
  }
  const { polly, symbols } = JSON.parse(readFileSync(voiceFile, "utf8"));
  const dir = join(ROOT, "public/audio", lang);
  mkdirSync(dir, { recursive: true });
  const manifest = { voice: polly.voice, files: {} };
  let made = 0;
  for (const text of spokenStrings(lang)) {
    const id = hash(`${lang}|${polly.voice}|${text}`);
    manifest.files[id] = true;
    if (existsSync(join(dir, `${id}.mp3`))) continue;
    // The clip is named after the display text but says code symbols as words;
    // the app maps the word timings back onto the display text.
    const base = { Text: toSpeech(text, symbols).text, VoiceId: polly.voice, Engine: polly.engine, LanguageCode: polly.language_code };
    writeFileSync(join(dir, `${id}.mp3`), await synth({ ...base, OutputFormat: "mp3" }));
    const marks = (await synth({ ...base, OutputFormat: "json", SpeechMarkTypes: ["word"] }))
      .toString("utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .map((m) => ({ t: m.time, start: m.start, end: m.end }));
    writeFileSync(join(dir, `${id}.marks.json`), JSON.stringify(marks));
    made++;
  }
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
  console.log(`[tts] ${lang}: ${made} new clips, ${Object.keys(manifest.files).length} total`);
}
