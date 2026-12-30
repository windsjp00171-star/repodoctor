// 還剩幾次付費的 AI 健檢。只用來顯示；真正扣次數的規則在資料庫的 claim_ai_credit。
// 這個檔案不可以 import 執行時的東西（只有型別），tests/ 才能直接用 node 跑。
import type { Order } from "./types";

const RECHECK_MS = 7 * 86_400_000;

export function creditsLeft(orders: Order[], now = Date.now()): { scans: number; rechecks: number } {
  const paid = orders.filter((o) => o.status === "paid");
  return {
    scans: paid.filter((o) => !o.used_at).length,
    rechecks: paid.filter((o) => o.used_at && !o.recheck_used_at && now - new Date(o.used_at).getTime() < RECHECK_MS).length,
  };
}
