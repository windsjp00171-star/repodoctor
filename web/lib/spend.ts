// 管理頁的「AI 花費」：把 ai_spend 的紀錄加總成今天和這個月。
// 這個檔案不可以 import 執行時的東西，tests/ 才能直接用 node 跑。

/** 免費的 AI 健檢全站每天的上限與單次先記的金額（台幣）。跟 worker/config.py 一致，tests/ 在守。 */
export const FREE_PER_DAY = 20;
export const MAX_PER_SCAN = 20;

export type SpendRow = { created_at: string; free: boolean; twd: number | string };
export type Sum = { twd: number; count: number };

const TAIPEI = 8 * 3_600_000;
const taipeiDate = (t: number) => new Date(t + TAIPEI).toISOString().slice(0, 10);

/** 台灣時間這個月 1 號 0 點，給資料庫查詢用。 */
export const monthStart = (now: number) => new Date(`${taipeiDate(now).slice(0, 7)}-01T00:00:00+08:00`).toISOString();

/** 今天與這個月（台灣時間）的花費，免費和付費分開。 */
export function sumSpend(rows: SpendRow[], now: number) {
  const day = taipeiDate(now);
  const month = day.slice(0, 7);
  const add = (free: boolean, prefix: string): Sum => {
    const hit = rows.filter((r) => r.free === free && taipeiDate(Date.parse(r.created_at)).startsWith(prefix));
    // 資料庫的 numeric 可能是字串，要先轉成數字再加
    return { twd: Math.round(hit.reduce((s, r) => s + Number(r.twd), 0) * 10) / 10, count: hit.length };
  };
  return { todayFree: add(true, day), todayPaid: add(false, day), monthFree: add(true, month), monthPaid: add(false, month) };
}
