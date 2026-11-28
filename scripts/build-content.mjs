// Content build: lesson YAML -> app JSON + English locale JSON, with checks.
//
//  1. Reads content/course.yaml and content/lessons/*.yaml and validates them.
//  2. Writes every child-facing English string to locales/en/ (generated; never hand-edit).
//  3. Compares other languages in locales/<lang>/ against English: missing and stale keys.
//  4. Runs every lesson with the same engine the app uses:
//       - watch/poke code runs without errors
//       - predict answers match what the code really prints
//       - fix code really fails, and its solution passes
//       - challenge solutions pass every test and the bonus rule
//  5. Publishes public/content/ and public/locales/ for the app.
// Any error stops the build.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, cpSync, rmSync, statSync } from "node:fs";
import { join, basename } from "node:path";
import { parse } from "yaml";
import { execute, judge, checkRule } from "../src/lib/engine.mjs";
import { hash, fillWords, lessonStrings } from "../src/lib/shared.mjs";

const ROOT = process.cwd();
const errors = [];
const warnings = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);
const writeJson = (file, data) => {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
};
const readYaml = (file) => parse(readFileSync(file, "utf8"));

const KINDS = ["story", "watch", "poke", "predict", "fix", "challenge", "recap"];
const EDITABLE = ["poke", "fix", "challenge"];

// ---------- 1. read and validate ----------
const course = readYaml(join(ROOT, "content/course.yaml"));
const lessonDir = join(ROOT, "content/lessons");
const lessons = {};
for (const f of readdirSync(lessonDir).filter((n) => n.endsWith(".yaml"))) {
  const lesson = readYaml(join(lessonDir, f));
  const where = `lessons/${f}`;
  if (lesson.id !== basename(f, ".yaml")) fail(where, `id "${lesson.id}" must match the file name`);
  for (const k of ["id", "world", "title", "steps"]) if (lesson[k] == null) fail(where, `missing "${k}"`);
  const ids = new Set();
  for (const step of lesson.steps ?? []) {
    const sw = `${where} step "${step.id}"`;
    if (!step.id) fail(where, "a step has no id");
    if (ids.has(step.id)) fail(sw, "duplicate step id");
    ids.add(step.id);
    if (!KINDS.includes(step.kind)) fail(sw, `unknown kind "${step.kind}"`);
    if (!step.pip) fail(sw, `missing "pip" text`);
    if (["watch", "poke", "predict", "fix"].includes(step.kind) && !step.code) fail(sw, `missing "code"`);
    if (EDITABLE.includes(step.kind) && !step.solution) fail(sw, `missing "solution"`);
    if (["fix", "challenge"].includes(step.kind) && !(step.tests?.length > 0)) fail(sw, "needs at least one test");
    if (step.kind === "predict" && (!Array.isArray(step.choices) || step.answer == null)) fail(sw, "needs choices and answer");
    if (step.require && !EDITABLE.includes(step.kind)) fail(sw, `"require" only works on poke, fix and challenge steps`);
    if (step.require && !step.require_hint) fail(sw, `has "require" but no "require_hint" for Pip to say when it is missed`);
    if (step.require && step.kind === "poke" && !step.goal_output) fail(sw, `"require" on a poke step needs a "goal_output"`);
  }
  if (!lesson.steps?.some((s) => s.kind === "challenge")) fail(where, "every lesson needs a challenge step");
  lessons[lesson.id] = lesson;
}
for (const w of course.worlds) {
  for (const l of w.lessons) {
    if (l.file && !lessons[l.file]) fail("course.yaml", `world ${w.id} lists "${l.file}" but no such lesson file exists`);
  }
}

// ---------- 2. English strings ----------
const enDir = join(ROOT, "locales/en");
const courseStrings = {};
for (const w of course.worlds) {
  courseStrings[`world.${w.id}`] = w.name;
  w.lessons.forEach((l, i) => {
    courseStrings[`world.${w.id}.lesson.${i}`] = l.file ? lessons[l.file]?.title : l.title;
  });
}
writeJson(join(enDir, "course.json"), courseStrings);
const enLesson = {};
for (const lesson of Object.values(lessons)) {
  enLesson[lesson.id] = lessonStrings(lesson);
  writeJson(join(enDir, "lessons", `${lesson.id}.json`), enLesson[lesson.id]);
}

// ---------- 3. other languages ----------
const languages = [];
for (const lang of readdirSync(join(ROOT, "locales"))) {
  const dir = join(ROOT, "locales", lang);
  if (!statSync(dir).isDirectory()) continue;
  const ui = existsSync(join(dir, "ui.json")) ? JSON.parse(readFileSync(join(dir, "ui.json"), "utf8")) : {};
  languages.push({ code: lang, name: ui._language_name ?? lang });
  if (lang === "en") continue;
  const compare = (en, file, where) => {
    const tr = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    let missing = 0;
    let stale = 0;
    for (const [key, text] of Object.entries(en)) {
      const entry = tr[key];
      if (entry == null) missing++;
      else if (typeof entry === "object" && entry.source_hash && entry.source_hash !== hash(text)) stale++;
    }
    if (missing) warn(`locales/${lang}`, `${where}: ${missing} missing strings (English is used instead)`);
    if (stale) warn(`locales/${lang}`, `${where}: ${stale} strings changed in English since they were translated`);
  };
  for (const name of ["ui.json", "errors.json"]) {
    compare(JSON.parse(readFileSync(join(enDir, name), "utf8")), join(dir, name), name);
  }
  compare(courseStrings, join(dir, "course.json"), "course.json");
  for (const [id, strings] of Object.entries(enLesson)) compare(strings, join(dir, "lessons", `${id}.json`), `lessons/${id}.json`);
}

// ---------- 4. run everything ----------
const run = (code, stdin = "") => execute(code, stdin);
const judgeCode = (code, tests, bonus_rule, require) => judge({ code, tests, bonus_rule, require });
const norm = (s) => s.replace(/\s+$/, "").split("\n").map((l) => l.trimEnd()).join("\n");

for (const lesson of Object.values(lessons)) {
  const words = lesson.words ?? {};
  const W = (t) => fillWords(t, words);
  for (const step of lesson.steps) {
    const where = `${lesson.id} step "${step.id}"`;
    const code = W(step.code ?? "");
    const tests = (step.tests ?? []).map((t) => ({ ...t, expected_output: W(t.expected_output ?? ""), input: W(t.input ?? "") }));
    if (step.kind === "watch" || step.kind === "poke") {
      const r = run(code);
      if (r.error) fail(where, `code raises ${r.error.raw}`);
    }
    if (step.kind === "poke") {
      const r = run(W(step.solution));
      if (r.error) fail(where, `solution raises ${r.error.raw}`);
      if (step.goal_output && norm(r.stdout) !== norm(W(step.goal_output))) fail(where, "solution does not reach goal_output");
      if (step.require && checkRule(W(step.solution), step.require) === false) fail(where, "solution misses its own require rule");
    }
    if (step.kind === "predict") {
      const r = run(code);
      const right = W(step.choices[step.answer]);
      if (r.error) fail(where, `code raises ${r.error.raw}`);
      else if (norm(r.stdout) !== norm(right)) fail(where, `answer "${right}" but the code prints "${norm(r.stdout)}"`);
    }
    if (step.kind === "fix") {
      const broken = judgeCode(code, tests, undefined, step.require);
      if (broken.passed) fail(where, "the broken code already passes, so there is nothing to fix");
    }
    if (EDITABLE.includes(step.kind) && step.kind !== "poke") {
      const solution = W(step.solution);
      const j = judgeCode(solution, tests, step.bonus_rule, step.require);
      if (j.missed_rule) fail(where, "solution passes its tests but misses its own require rule");
      else if (!j.passed) fail(where, `solution fails its tests (${j.tests_passed}/${j.tests_total})`);
      else if (j.bonus === false) fail(where, "solution passes but misses its own bonus rule");
      if (step.kind === "challenge" && step.starter && judgeCode(W(step.starter), tests, undefined, step.require).passed)
        fail(where, "the starter code already passes the challenge");
    }
  }
}

// ---------- 5. publish ----------
if (warnings.length) console.warn(warnings.map((w) => `  warning  ${w}`).join("\n"));
if (errors.length) {
  console.error(errors.map((e) => `  error    ${e}`).join("\n"));
  console.error(`\n[content] ${errors.length} error(s). Fix them and run again.`);
  process.exit(1);
}

const pubContent = join(ROOT, "public/content");
const pubLocales = join(ROOT, "public/locales");
rmSync(pubContent, { recursive: true, force: true });
rmSync(pubLocales, { recursive: true, force: true });
writeJson(join(pubContent, "course.json"), {
  worlds: course.worlds.map((w) => ({
    id: w.id,
    lessons: w.lessons.map((l, i) => ({ index: i, id: l.file ?? null })),
  })),
});
for (const lesson of Object.values(lessons)) writeJson(join(pubContent, "lessons", `${lesson.id}.json`), lesson);
cpSync(join(ROOT, "locales"), pubLocales, { recursive: true });
writeJson(join(pubLocales, "index.json"), { languages });

console.log(
  `[content] ${Object.keys(lessons).length} lessons checked, ${languages.length} language(s): ${languages
    .map((l) => l.code)
    .join(", ")}`,
);
