// 「能不能上線」的結論。由程式照固定規則判斷，不問 AI：同一份報告永遠得到同一個結論，也不多花錢。
// 這個檔案不可以 import 執行時的東西（只有型別），tests/ 才能直接用 node 跑。
import type { Finding, Report } from "./types";

/** stop 先不要上線｜fix 先處理完這幾項｜partial 看過的部分可以，但沒全部看完｜unknown 沒檢查到登入與權限｜ready 沒看到擋路的問題 */
export type VerdictLevel = "stop" | "fix" | "partial" | "unknown" | "ready";

type Judged = Pick<Finding, "severity" | "category">;
type Checked = Pick<Report, "category_scores" | "coverage">;

// 會讓資料外洩、被盜用的三類。其他類別（重複、規範、衛生）影響的是之後好不好改，不擋上線，除非到「高」。
const SAFETY = ["auth", "secrets", "database"];
const rank = (f: Judged) => ["critical", "high", "medium", "low"].indexOf(f.severity) * 10 + (SAFETY.indexOf(f.category) + 1 || 9);

const blocks = (f: Judged) =>
  f.severity === "critical" || f.severity === "high" || (f.severity === "medium" && SAFETY.includes(f.category));

/** 沒檢查完的安全項目。missing＝完全沒檢查到（略過、失敗），partial＝只看了一部分。「不適用」不算。 */
export function gaps(r: Checked): { missing: string[]; partial: string[] } {
  const status = (k: string) => r.coverage[k]?.status ?? (r.category_scores[k] == null ? "skipped" : "done");
  return {
    missing: SAFETY.filter((k) => ["skipped", "failed"].includes(status(k))),
    partial: SAFETY.filter((k) => status(k) === "partial"),
  };
}

export function verdict<F extends Judged>(r: Checked & { findings: F[] }): { level: VerdictLevel; blockers: F[] } {
  const blockers = r.findings.filter(blocks).sort((a, b) => rank(a) - rank(b));
  const { missing, partial } = gaps(r);
  const level: VerdictLevel =
    blockers.some((f) => f.severity === "critical" || (f.severity === "high" && (f.category === "auth" || f.category === "secrets"))) ? "stop"
    : blockers.length ? "fix"
    : missing.length ? "unknown"       // 沒檢查到，不可以說可以上線
    : partial.length ? "partial"
    : "ready";
  return { level, blockers };
}
