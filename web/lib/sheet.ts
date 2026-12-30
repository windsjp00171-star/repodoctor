// 健檢報告書的「檢查結果表」：每一類寫成一列（發現什麼、判定）。
// 這個檔案不可以 import 執行時的東西（只有型別），tests/ 才能直接用 node 跑。
import type { Finding, Report } from "./types";

/** abnormal 異常｜watch 留意｜normal 正常｜partial 只檢查了一部分｜unchecked 沒檢查到｜na 不適用｜expired 細節已過期刪除 */
export type Judgement = "abnormal" | "watch" | "normal" | "partial" | "unchecked" | "na" | "expired";

type Item = Pick<Finding, "severity" | "category">;
type Checked = Pick<Report, "category_scores" | "coverage">;
const ORDER = ["critical", "high", "medium", "low"];

/** ★ 沒檢查到、只查一部分、細節已刪除，都不可以寫成「正常」：那跟「沒有發現問題」意思相反。 */
export function judge<F extends Item>(r: Checked & { findings: F[] }, category: string, expired = false): { judgement: Judgement; found: F[] } {
  const found = r.findings.filter((f) => f.category === category)
    .sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
  const status = r.coverage[category]?.status;
  const checked = r.category_scores[category] != null;
  const judgement: Judgement =
    found.length ? (ORDER.indexOf(found[0].severity) <= 1 ? "abnormal" : "watch")
    : status === "failed" || status === "skipped" ? "unchecked"
    : !checked ? "na"
    : expired ? "expired"
    : status === "partial" ? "partial"
    : "normal";
  return { judgement, found };
}
