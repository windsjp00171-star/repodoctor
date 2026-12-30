// 掃描中的檢查單：worker 回報的進度（0–100）對應到第幾步。
// ★ from 要跟 worker/cli.py 的 prog.emit(數字, ...) 一致，tests/steps.test.mjs 會核對。
// 這個檔案不可以 import 執行時的東西，tests/ 才能直接用 node 跑。
export const STEPS = [
  { key: "download", from: 0, ai: false },
  { key: "secrets", from: 5, ai: false },
  { key: "database", from: 40, ai: false },
  { key: "hygiene", from: 48, ai: false },
  { key: "duplication", from: 55, ai: false },
  { key: "auth", from: 60, ai: true },
  { key: "duplicationAi", from: 80, ai: true },
  { key: "drift", from: 90, ai: true },
] as const;

export type StepState = "past" | "now" | "waiting";

/** 每一步現在的狀態。排隊中＝全部等待。past 只代表「這一步跑過了」，有沒有查完整以報告為準。 */
export function stepStates(progress: number, useAi: boolean, queued = false): { key: (typeof STEPS)[number]["key"]; state: StepState }[] {
  const steps = STEPS.filter((s) => useAi || !s.ai);
  return steps.map((s, i) => {
    const end = steps[i + 1]?.from ?? 100;
    return { key: s.key, state: queued || progress < s.from ? "waiting" : progress >= end ? "past" : "now" };
  });
}
