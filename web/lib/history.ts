// 「我的專案」用：一個專案最近幾次的分數，以及一眼看得懂的狀態。
// 這個檔案不可以 import 執行時的東西（只有型別），tests/ 才能直接用 node 跑。
import type { ScanRow } from "./types";

export type HistoryScan = Pick<ScanRow, "id" | "repo_id" | "score" | "category_scores" | "coverage" | "created_at">;
type Checked = Pick<ScanRow, "category_scores" | "coverage">;

/** 這次檢查了哪些項目。範圍不同（例如多了 AI 健檢）的分數不能放在一起比。 */
const scope = (s: Checked) =>
  Object.keys(s.category_scores ?? {}).filter((k) => s.category_scores![k] != null).sort().join()
  + (s.coverage?.duplication?.note?.startsWith("只跑了規則") ? "|rules" : "");

/** 最近幾次的分數，舊的在前；從最新一次往回數，遇到檢查範圍不同的就跳過。scans 要新的在前。 */
export function scoreHistory(scans: HistoryScan[], max = 4): number[] {
  const latest = scans[0];
  if (!latest || latest.score == null) return [];
  return scans.filter((s) => s.score != null && scope(s) === scope(latest)).slice(0, max).map((s) => s.score!).reverse();
}

export type RepoState = "abnormal" | "watch" | "partial" | "normal" | "running" | "failed" | "never";
type Last = Pick<ScanRow, "status" | "summary"> & Partial<Checked>;

/** 登入與權限沒檢查到：沒找到問題也不可以寫成正常。 */
export const authUnchecked = (s: Partial<Checked>) => ["skipped", "failed"].includes(s.coverage?.auth?.status ?? "skipped");

export function repoState(last: Last | null): RepoState {
  if (!last) return "never";
  if (last.status === "failed") return "failed";
  if (last.status !== "done") return "running";
  const s = last.summary;
  if (!s) return "partial";
  if (s.critical || s.high) return "abnormal";
  if (s.medium || s.low) return "watch";
  return authUnchecked(last) || last.coverage?.auth?.status === "partial" ? "partial" : "normal";
}
