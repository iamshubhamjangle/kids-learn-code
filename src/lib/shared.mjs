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
    for (const f of ["pip", "right", "wrong", "goal_reached"]) {
      if (step[f]) s[`${step.id}.${f}`] = step[f];
    }
    (step.hints ?? []).forEach((h, i) => (s[`${step.id}.hints.${i}`] = h));
  }
  return s;
}
