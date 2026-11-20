// Turns the computer's error into one sentence Pip can say. The patterns live
// here; the sentences live in locales/<lang>/errors.json.

import type { PyError } from "./types";

type Rule = { id: string; type: string | string[]; re?: RegExp; vars?: (m: RegExpMatchArray) => Record<string, string> };

const RULES: Rule[] = [
  { id: "name_not_defined", type: "ReferenceError", re: /^(\S+) is not defined/, vars: (m) => ({ name: m[1] }) },
  { id: "unterminated_string", type: "SyntaxError", re: /Unterminated string|Unterminated template/ },
  { id: "not_a_function", type: "TypeError", re: /^(.+) is not a function/, vars: (m) => ({ name: m[1] }) },
  { id: "locked_box", type: "TypeError", re: /Assignment to constant/ },
  { id: "box_twice", type: "SyntaxError", re: /has already been declared/ },
  { id: "timeout", type: "Timeout" },
  { id: "forever_function", type: "StackOverflow" },
  { id: "no_input", type: "Error", re: /no more input/ },
  { id: "invalid_syntax", type: "SyntaxError" },
];

export function friendlyError(err: PyError, strings: Record<string, string>): string {
  for (const rule of RULES) {
    const types = Array.isArray(rule.type) ? rule.type : [rule.type];
    if (!types.includes(err.type)) continue;
    let vars: Record<string, string> = {};
    if (rule.re) {
      const m = err.message.match(rule.re);
      if (!m) continue;
      vars = rule.vars?.(m) ?? {};
    }
    return fill(strings[rule.id] ?? strings.fallback ?? err.raw, { line: String(err.line ?? "?"), ...vars });
  }
  return fill(strings.fallback ?? err.raw, { line: String(err.line ?? "?") });
}

export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
