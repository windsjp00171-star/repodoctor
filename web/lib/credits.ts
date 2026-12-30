// 還剩幾次付費的 AI 健檢。只用來顯示；真正扣次數的規則在資料庫的 claim_ai_credit。
// 這個檔案不可以 import 執行時的東西（只有型別），tests/ 才能直接用 node 跑。
import type { Order } from "./types";

const RECHECK_MS = 7 * 86_400_000;

export type Recheck = { repo: number | null; until: string };

/** unused：付了款還沒用的訂單編號；rechecks：還能免費複檢的專案（GitHub 的 repo 編號）與期限。 */
export function creditsLeft(orders: Order[], now = Date.now()): { unused: string[]; rechecks: Recheck[] } {
  const paid = orders.filter((o) => o.status === "paid");
  return {
    unused: paid.filter((o) => !o.used_at).map((o) => o.trade_no),
    rechecks: paid.filter((o) => o.used_at && !o.recheck_used_at)
      .map((o) => ({ repo: o.used_repo, until: new Date(Date.parse(o.used_at!) + RECHECK_MS).toISOString() }))
      .filter((r) => Date.parse(r.until) > now),
  };
}
