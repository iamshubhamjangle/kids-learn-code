// Small helpers shared by the app and the build scripts (plain JS on purpose).

/** FNV-1a 32-bit hash as 8 hex characters. Used for audio files and stale-translation checks. */
export function hash(text) {
  let h = 0x811c9dc5;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Replace {{key}} with the lesson's words in the current language. */
export function fillWords(text, words) {
  if (typeof text !== "string") return text;
  return text.replace(/\{\{(\w+)\}\}/g, (m, key) => (words && key in words ? words[key] : m));
}

/**
 * The child-facing strings of a lesson, as flat key -> English text.
 * Keys are stable: step id plus field, so translations survive reordering.
 */
export function lessonStrings(lesson) {
  const s = {};
  s.title = lesson.title;
  if (lesson.card?.meaning) s["card.meaning"] = lesson.card.meaning;
  (lesson.mission ?? []).forEach((m, i) => (s[`mission.${i}`] = m));
  for (const [k, v] of Object.entries(lesson.words ?? {})) s[`words.${k}`] = v;
  for (const step of lesson.steps) {
    for (const f of ["pip", "right", "wrong", "goal_reached", "require_hint", "bonus_tip"]) {
      if (step[f]) s[`${step.id}.${f}`] = step[f];
    }
    (step.hints ?? []).forEach((h, i) => (s[`${step.id}.hints.${i}`] = h));
  }
  return s;
}

/**
 * What the voice should say for a piece of display text. Code symbols become
 * words from the language's voice.json `symbols` (" -> "quote mark"), so
 * `Put a " before Hi` is read as "Put a quote mark before Hi".
 *   - a symbol on its own ("+", ",") is always said as its word
 *   - a word with quotes, brackets or blanks in it is code: every symbol in it is said
 *   - everything else is left for the voice to read normally
 * Returns the spoken text plus a map of [spokenStart, displayStart] pairs, so
 * the word being spoken can still be highlighted in the display text.
 */
export function toSpeech(text, symbols) {
  const sym = symbols ?? {};
  let out = "";
  const map = [];
  for (const m of String(text).matchAll(/\S+|\s+/g)) {
    const tok = m[0];
    let said = tok;
    if (/\S/.test(tok)) {
      if (Object.hasOwn(sym, tok)) said = sym[tok];
      else if (/["()_]/.test(tok))
        said = tok
          .replace(/_+/g, "_")
          .replace(/[^\p{L}\p{N}\s']/gu, (ch) => (sym[ch] ? ` ${sym[ch]} ` : ch))
          .replace(/\s+/g, " ")
          .trim();
      map.push([out.length, m.index]);
    }
    out += said;
  }
  return { text: out, map };
}

/** Turn a position in spoken text back into a position in the display text. */
export function toDisplay(map, spokenIndex) {
  let at = -1;
  for (const [spoken, display] of map) {
    if (spoken > spokenIndex) break;
    at = display;
  }
  return at;
}
