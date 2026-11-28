// Compares what Pip's computer showed with the target screen, letter by
// letter, so Pip can say exactly what is different ("The h needs to be a big
// H") and the stage can light up just those letters.

/** Which letters of `a` and of `b` are not shared (longest common subsequence). */
export function charMarks(a: string, b: string): { a: boolean[]; b: boolean[] } {
  const x = Array.from(a);
  const y = Array.from(b);
  const n = x.length;
  const m = y.length;
  // lcs[i][j] = length of the LCS of x[i..] and y[j..]
  const lcs = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const ma = new Array<boolean>(n).fill(true);
  const mb = new Array<boolean>(m).fill(true);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      ma[i++] = false;
      mb[j++] = false;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++;
    else j++;
  }
  return { a: ma, b: mb };
}

/** A ui.json key for Pip's sentence, plus the values for its {placeholders}. */
export interface DiffNote {
  key: string;
  vars?: Record<string, string | number>;
  /** Also say diff.also_case: the letters differ in big/small too. */
  alsoCase?: boolean;
}

const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
const isMark = (ch: string) => !/[\p{L}\p{N}\s]/u.test(ch);
const unique = (xs: string[]) => [...new Set(xs)];

/**
 * Why `got` is not `want`, for a child. `line` is the first different line
 * (0-based), as the judge reports it.
 */
export function explainDiff(got: string[], want: string[], line: number | null): DiffNote {
  if (got.every((l) => l.trim() === "")) return { key: "diff.empty" };
  const i = line ?? 0;
  if (i >= got.length) return { key: "diff.missing_line", vars: { want: want.length, got: got.length } };
  if (i >= want.length) return { key: "diff.extra_line", vars: { want: want.length } };
  const g = got[i];
  const w = want[i];
  const n = i + 1;

  // Only big/small letters are different.
  if (g.toLowerCase() === w.toLowerCase()) {
    const gs = Array.from(g);
    const ws = Array.from(w);
    const k = ws.findIndex((ch, idx) => ch !== gs[idx]);
    const big = ws[k] !== ws[k].toLowerCase();
    return { key: big ? "diff.case_big" : "diff.case_small", vars: { got: gs[k], want: ws[k], n } };
  }

  // Same letters, so only marks (, ! ") or spaces are different.
  if (letters(g) === letters(w)) {
    const marks = charMarks(g, w);
    const gs = Array.from(g);
    const ws = Array.from(w);
    const missing = unique(ws.filter((ch, k) => marks.b[k] && isMark(ch)));
    const extra = unique(gs.filter((ch, k) => marks.a[k] && isMark(ch)));
    const alsoCase = g.replace(/[^\p{L}]/gu, "") !== w.replace(/[^\p{L}]/gu, "");
    if (missing.length) return { key: "diff.missing_marks", vars: { marks: missing.join(" "), n }, alsoCase };
    if (extra.length) return { key: "diff.extra_marks", vars: { marks: extra.join(" "), n }, alsoCase };
    return { key: "diff.spaces", vars: { n }, alsoCase };
  }

  return { key: "diff.other", vars: { n } };
}
