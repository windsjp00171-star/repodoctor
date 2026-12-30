/** 健康分數的數字：報告書和專案清單共用同一組顏色門檻。 */
export function Score({ value, className = "" }: { value: number | null; className?: string }) {
  const color = value == null ? "text-muted" : value < 60 ? "text-critical" : value < 80 ? "text-high" : "text-healthy";
  return <span className={`font-serif font-black tabular-nums ${color} ${className}`}>{value ?? "—"}</span>;
}
