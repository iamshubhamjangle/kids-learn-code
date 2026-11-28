// Pipnauts code engine: runs a child's JavaScript safely and judges it.
// Shared by the browser worker (src/lib/code.worker.ts) and the content build.
//
// Before running, the code is rewritten so that every statement first calls
// __s(line). That one hook records which line is running (for Slow-mo and
// Step), and stops endless loops by counting steps and watching the clock.
// Kids get a friendly print() (and input()); console.log works too.

import { parse } from "acorn";

const PARSE = { ecmaVersion: "latest", sourceType: "script", locations: true, allowReturnOutsideFunction: false };
const LIMIT = Symbol("limit");

/* ---------- formatting printed values ---------- */
function show(v, nested = false) {
  if (typeof v === "string") return nested ? JSON.stringify(v) : v;
  if (Array.isArray(v)) return `[${v.map((x) => show(x, true)).join(", ")}]`;
  if (v && typeof v === "object") {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return String(v);
}

/* ---------- walking the syntax tree ---------- */
function walk(node, visit) {
  if (!node || typeof node.type !== "string") return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === "loc") continue;
    const val = node[key];
    if (Array.isArray(val)) val.forEach((c) => c && typeof c.type === "string" && walk(c, visit));
    else if (val && typeof val.type === "string") walk(val, visit);
  }
}

const LOOPS = ["WhileStatement", "DoWhileStatement", "ForStatement", "ForInStatement", "ForOfStatement"];

/** Insert __s(line) before every statement and at the top of every loop body. */
export function instrument(code) {
  const ast = parse(code, PARSE);
  const edits = []; // { pos, text, rank } rank 0 inserted before rank 1 at the same spot
  const guard = (stmt) => edits.push({ pos: stmt.start, text: `__s(${stmt.loc.start.line});`, rank: 0 });
  walk(ast, (node) => {
    const list =
      node.type === "SwitchCase"
        ? node.consequent
        : ["Program", "BlockStatement", "StaticBlock"].includes(node.type)
          ? node.body
          : null;
    if (list) list.forEach(guard);
    if (LOOPS.includes(node.type)) {
      const b = node.body;
      const line = node.loc.start.line;
      if (b.type === "BlockStatement") edits.push({ pos: b.start + 1, text: `__s(${line});`, rank: 0 });
      else {
        edits.push({ pos: b.start, text: `{__s(${line});`, rank: 0 });
        edits.push({ pos: b.end, text: `}`, rank: 1 });
      }
    }
  });
  edits.sort((a, b) => b.pos - a.pos || a.rank - b.rank);
  let out = code;
  for (const e of edits) out = out.slice(0, e.pos) + e.text + out.slice(e.pos);
  return { ast, code: out };
}

function syntaxError(e) {
  const message = String(e.message).replace(/\s*\(\d+:\d+\)$/, "");
  return { type: "SyntaxError", message, line: e.loc?.line ?? null, raw: `SyntaxError: ${message} (line ${e.loc?.line ?? "?"})` };
}

/** Run code once. Returns { stdout, events, error } like a judge's test run. */
export function execute(code, stdin = "", { maxSteps = 200000, maxMs = 3000, maxLines = 500 } = {}) {
  const events = [];
  let line = 0;
  let steps = 0;
  let out = "";
  let pending = "";
  let lines = 0;
  const started = Date.now();
  const inputs = (stdin ?? "").replace(/\r\n/g, "\n").split("\n");
  if (inputs.at(-1) === "") inputs.pop();

  const push = (text) => {
    if (++lines > maxLines) throw { [LIMIT]: "output" };
    events.push({ type: "out", text, line });
  };
  const write = (s) => {
    out += s;
    const parts = (pending + s).split("\n");
    pending = parts.pop();
    parts.forEach(push);
  };
  const print = (...args) => write(args.map((a) => show(a)).join(" ") + "\n");
  const input = (prompt = "") => {
    if (prompt) write(String(prompt));
    if (!inputs.length) throw new Error("no more input");
    return inputs.shift();
  };
  const __s = (n) => {
    if (++steps > maxSteps) throw { [LIMIT]: "steps" };
    if (steps % 1000 === 0 && Date.now() - started > maxMs) throw { [LIMIT]: "time" };
    line = n;
    if (events.length < 2000) events.push({ type: "line", line: n });
  };

  let src;
  try {
    src = instrument(code).code;
  } catch (e) {
    return { stdout: "", events: [], error: syntaxError(e) };
  }

  let error = null;
  try {
    // Shadow the worker's globals so kids' code only sees what lessons need.
    const blocked = ["self", "globalThis", "postMessage", "fetch", "importScripts", "XMLHttpRequest", "WebSocket", "setTimeout", "setInterval"];
    const fn = new Function("__s", "print", "input", "console", ...blocked, `"use strict";\n${src}`);
    fn(__s, print, input, { log: print, info: print, warn: print, error: print }, ...blocked.map(() => undefined));
  } catch (e) {
    if (e && e[LIMIT]) {
      error = { type: "Timeout", message: e[LIMIT], line, raw: "Stopped: the program ran too long." };
    } else if (e instanceof SyntaxError) {
      error = { type: "SyntaxError", message: e.message, line, raw: `SyntaxError: ${e.message}` };
    } else if (e instanceof Error) {
      const type = e instanceof RangeError && /call stack/i.test(e.message) ? "StackOverflow" : e.name || "Error";
      error = { type, message: e.message, line, raw: `${e.name}: ${e.message} (line ${line})` };
    } else {
      error = { type: "Error", message: show(e), line, raw: `Error: ${show(e)} (line ${line})` };
    }
  }
  if (pending) {
    try {
      push(pending);
    } catch {
      /* already over the output limit */
    }
  }
  return { stdout: out, events, error };
}

/* ---------- judging ---------- */
const normalize = (text) => {
  const ls = (text ?? "").replace(/\r\n/g, "\n").split("\n").map((l) => l.trimEnd());
  while (ls.length && ls.at(-1) === "") ls.pop();
  return ls;
};

function firstDiff(got, want) {
  for (let i = 0; i < Math.max(got.length, want.length); i++) if (got[i] !== want[i]) return i;
  return null;
}

const OPS = { add: "+", sub: "-", mult: "*", div: "/", mod: "%", pow: "**" };
const NODES = {
  for: ["ForStatement", "ForOfStatement", "ForInStatement"],
  while: ["WhileStatement", "DoWhileStatement"],
  if: ["IfStatement"],
  def: ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"],
  template: ["TemplateLiteral"],
  assign: ["VariableDeclaration", "AssignmentExpression"],
  list: ["ArrayExpression"],
  return: ["ReturnStatement"],
};

function matches(node, what) {
  if (what in OPS) return node.type === "BinaryExpression" && node.operator === OPS[what];
  if (what in NODES) return NODES[what].includes(node.type);
  if (what.startsWith("call:")) return node.type === "CallExpression" && node.callee.type === "Identifier" && node.callee.name === what.slice(5);
  throw new Error(`unknown bonus rule item: ${what}`);
}

/** Bonus rule judged on the syntax tree: true, false, or null when there is no rule. */
export function checkRule(code, rule) {
  if (!rule) return null;
  let ast;
  try {
    ast = parse(code, PARSE);
  } catch {
    return false;
  }
  let scope = ast;
  if (rule.statement != null) {
    scope = ast.body[rule.statement - 1];
    if (!scope) return false;
  }
  const nodes = [];
  walk(scope, (n) => nodes.push(n));
  const must = Array.isArray(rule.must_use) ? rule.must_use : rule.must_use ? [rule.must_use] : [];
  if (!must.every((w) => nodes.some((n) => matches(n, w)))) return false;
  if (rule.max_statements != null && ast.body.length > rule.max_statements) return false;
  return true;
}

/**
 * Run code against every test, then apply the rules.
 *   require    - must hold to pass at all (e.g. the fix must really use +)
 *   bonus_rule - decides the third star
 */
export function judge({ code, tests = [], bonus_rule, require }) {
  let passed = 0;
  const results = tests.map((t) => {
    const r = execute(code, t.input ?? "");
    const got = normalize(r.stdout);
    const want = normalize(t.expected_output ?? "");
    const ok = !r.error && got.length === want.length && got.every((g, i) => g === want[i]);
    if (ok) passed++;
    return { ...r, ok, got, want, first_diff: ok ? null : firstDiff(got, want), hidden: !!t.hidden };
  });
  const all = tests.length > 0 && passed === tests.length;
  const missedRule = all && !!require && checkRule(code, require) === false;
  const ok = all && !missedRule;
  return {
    passed: ok,
    tests_passed: passed,
    tests_total: tests.length,
    bonus: ok ? checkRule(code, bonus_rule) : null,
    missed_rule: missedRule,
    results,
  };
}
