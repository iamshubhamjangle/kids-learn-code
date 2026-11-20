export type StepKind = "story" | "watch" | "poke" | "predict" | "fix" | "challenge" | "recap";

export interface TestCase {
  expected_output: string;
  input?: string;
  hidden?: boolean;
}

export interface BonusRule {
  statement?: number;
  must_use?: string | string[];
  max_statements?: number;
}

export interface Step {
  id: string;
  kind: StepKind;
  pip: string;
  scene?: string;
  mission?: number;
  code?: string;
  starter?: string;
  solution?: string;
  tests?: TestCase[];
  bonus_rule?: BonusRule;
  hints?: string[];
  choices?: string[];
  answer?: number;
  right?: string;
  wrong?: string;
  goal_output?: string;
  goal_reached?: string;
}

export interface Lesson {
  id: string;
  world: number;
  title: string;
  ages: string;
  minutes: number;
  new_words: string[];
  card?: { word: string; meaning: string; example: string };
  mission?: string[];
  words?: Record<string, string>;
  steps: Step[];
}

export interface Course {
  worlds: { id: number; lessons: { index: number; id: string | null }[] }[];
}

export interface PyError {
  type: string;
  message: string;
  line: number | null;
  raw: string;
}

export type PyEvent = { type: "line"; line: number } | { type: "out"; text: string; line: number };

export interface RunResult {
  stdout: string;
  events: PyEvent[];
  error: PyError | null;
}

export interface TestResult extends RunResult {
  ok: boolean;
  got: string[];
  want: string[];
  first_diff: number | null;
  hidden: boolean;
}

export interface JudgeResult {
  passed: boolean;
  tests_passed: number;
  tests_total: number;
  bonus: boolean | null;
  results: TestResult[];
}
