import { copy } from "@/lib/copy";
import { rulesOnly } from "@/lib/improve";
import { judge, type Judgement } from "@/lib/sheet";
import type { Report } from "@/lib/types";

const COLOR: Record<Judgement, string> = {
  abnormal: "text-critical", watch: "text-high", normal: "text-healthy",
  partial: "text-high", unchecked: "text-high", na: "text-muted", expired: "text-muted",
};
const AI_CATS = new Set(["auth", "drift"]);

/** 檢查結果表：跟紙本健檢報告一樣，一個項目一列。首頁的範例（compact）和報告頁共用。 */
export function ResultTable({ report, expired = false, compact = false }: { report: Report; expired?: boolean; compact?: boolean }) {
  const t = copy.sheet;
  const cell = compact ? "py-2.5" : "py-3";
  // 手機放不下的欄位收起來：參考值每一列都是 0，分數桌機才需要逐項看
  const wide = "hidden sm:table-cell";
  return (
    <table className="w-full border-collapse text-left text-[0.94rem] leading-snug">
      <caption className="sr-only">{t.caption}</caption>
      <thead>
        <tr className="border-b border-text text-xs text-muted">
          <th scope="col" className="py-2 pr-3 font-medium">{t.item}</th>
          <th scope="col" className="py-2 pr-3 font-medium">{t.result}</th>
          <th scope="col" className={`whitespace-nowrap py-2 pr-4 font-medium ${wide}`}>{t.reference}</th>
          {!compact && <th scope="col" className={`whitespace-nowrap py-2 pr-4 font-medium ${wide}`}>{t.score}</th>}
          <th scope="col" className="whitespace-nowrap py-2 font-medium">{t.judgement}</th>
        </tr>
      </thead>
      <tbody>
        {Object.entries(copy.categories).map(([k, label]) => {
          const { judgement, found } = judge(report, k, expired);
          const cov = report.coverage[k];
          const ignored = k === "secrets" ? cov?.ignored?.length ?? 0 : 0;
          const note =
            judgement === "unchecked" ? (cov?.status === "failed" ? copy.report.failed : AI_CATS.has(k) ? copy.report.needsAi : t.unchecked)
            : k === "duplication" && rulesOnly(report) ? copy.report.rulesOnly
            : cov?.status === "partial" ? copy.report.partial
            : ignored ? copy.report.ignoredExamples(ignored)
            : null;
          return (
            <tr key={k} className="border-b border-border align-top">
              <th scope="row" className={`whitespace-nowrap pr-3 font-bold ${cell}`}>{label}</th>
              <td className={`pr-3 [overflow-wrap:anywhere] ${cell}`}>
                {found.length ? <>{found[0].title}{found.length > 1 && <span className="text-muted">{t.andMore(found.length)}</span>}</>
                  : judgement === "unchecked" ? note : t.empty[judgement]}
                {note && judgement !== "unchecked" && judgement !== "partial" && <span className="block text-xs text-muted">{note}</span>}
                {judgement === "partial" && note !== copy.report.partial && <span className="block text-xs text-muted">{note}</span>}
              </td>
              <td className={`pr-4 tabular-nums text-muted ${cell} ${wide}`}>{judgement === "na" ? "－" : "0"}</td>
              {!compact && <td className={`pr-4 tabular-nums ${cell} ${wide}`}>{report.category_scores[k] ?? "－"}</td>}
              <td className={`whitespace-nowrap font-bold ${cell} ${COLOR[judgement]}`}>{t.judgements[judgement]}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
