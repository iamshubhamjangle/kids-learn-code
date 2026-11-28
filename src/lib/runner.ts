// Talks to the code worker. The engine stops endless loops itself; if a run
// still hangs past the hard limit, the worker is replaced and the run reports
// a Timeout.

import type { BonusRule, JudgeResult, RunResult, TestCase } from "./types";

const HARD_LIMIT_MS = 5000;

class Runner {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; timer: ReturnType<typeof setTimeout>; kind: string }>();

  private get w(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL("./code.worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (e: MessageEvent) => {
        const p = this.pending.get(e.data.id);
        if (!p) return;
        clearTimeout(p.timer);
        this.pending.delete(e.data.id);
        p.resolve(e.data.crash ? failed(p.kind, e.data.crash) : e.data.result);
      };
    }
    return this.worker;
  }

  private send<T>(type: "run" | "judge", payload: unknown): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.worker?.terminate();
        this.worker = null;
        resolve(failed(type, "timeout") as T);
      }, HARD_LIMIT_MS);
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, timer, kind: type });
      this.w.postMessage({ id, type, payload });
    });
  }

  run(code: string, stdin = ""): Promise<RunResult> {
    return this.send<RunResult>("run", { code, stdin });
  }

  judge(code: string, tests: TestCase[], bonus_rule?: BonusRule, require?: BonusRule): Promise<JudgeResult> {
    return this.send<JudgeResult>("judge", { code, tests, bonus_rule, require });
  }
}

function failed(kind: string, why: string): RunResult | JudgeResult {
  const error = {
    type: why === "timeout" ? "Timeout" : "Crash",
    message: why,
    line: null,
    raw: why === "timeout" ? "Stopped: the program ran too long." : why,
  };
  const run: RunResult = { stdout: "", events: [], error };
  if (kind === "run") return run;
  return { passed: false, tests_passed: 0, tests_total: 1, bonus: null, results: [{ ...run, ok: false, got: [], want: [], first_diff: 0, hidden: false }] };
}

export const runner = new Runner();
