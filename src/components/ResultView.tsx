"use client";
import { useState } from "react";
import type { JudgeResult } from "@/lib/types";
import { useLocale } from "@/lib/i18n";

/** One line under the code after a judged run. Pip explains errors in the guide panel. */
export function ResultView({ result, stars }: { result: JudgeResult; stars?: number | null }) {
  const { t } = useLocale();
  const [raw, setRaw] = useState(false);
  const shown = result.results.find((r) => !r.ok) ?? result.results[0];
  return (
    <div className={`rounded-xl border-2 border-ink px-3 py-2 ${result.passed ? "bg-leaf/50" : "bg-berry-soft"}`} role="status" data-testid="result">
      <div className="flex flex-wrap items-center gap-3">
        <strong>{result.passed ? t("result.pass") : shown?.error ? t("result.error") : t("result.fail")}</strong>
        {result.tests_total > 1 && <span className="chip">{t("result.tests", { passed: result.tests_passed, total: result.tests_total })}</span>}
        {result.passed && stars != null && (
          <span className="chip !bg-sun" data-testid="stars-earned" data-stars={stars}>
            {"★".repeat(stars)}
            <span className="opacity-30">{"★".repeat(3 - stars)}</span>
          </span>
        )}
        {result.passed && result.bonus === false && <span className="text-sm font-semibold">{t("stars.bonus_tip")}</span>}
        {!result.passed && shown?.error && (
          <button type="button" className="ml-auto text-sm font-bold underline" onClick={() => setRaw(!raw)}>
            {raw ? t("result.hide_raw") : t("result.show_raw")}
          </button>
        )}
      </div>
      {raw && shown?.error && <pre className="screen mt-2 overflow-x-auto p-2 text-sm">{shown.error.raw}</pre>}
    </div>
  );
}
