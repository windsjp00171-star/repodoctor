// 動畫參數集中在這裡，全站共用同一組節奏（SPEC CLAUDE.md 規則）。
import type { CSSProperties } from "react";
export const motion = {
  scanCycleS: 2.4, // 掃描光掃過檢查單目前那一列
  stampMs: 450, // 總評蓋章
  pollMs: 600, // 掃描中多久問一次進度
  copiedMs: 1600, // 「已複製」停留多久
} as const;

export const motionCssVars = {
  "--motion-scan": `${motion.scanCycleS}s`,
  "--motion-stamp": `${motion.stampMs}ms`,
} as CSSProperties;
