"use client";
import { batchFixPrompt, copy } from "@/lib/copy";
import { compare, type Previous } from "@/lib/improve";
import type { Report } from "@/lib/types";
import { gaps, verdict, type VerdictLevel } from "@/lib/verdict";
import { CopyButton } from "./CopyButton";
import { Stamp } from "./Stamp";

const COLOR: Record<VerdictLevel, string> = {
  stop: "text-critical", fix: "text-high", partial: "text-rx", unknown: "text-text", ready: "text-healthy",
};
const SHOW = 3;

/** 報告書的總評：能不能上線（蓋章）、最該先修哪幾件。 */
export function VerdictPanel({ report, previous, context }: { report: Report; previous: Previous | null; context: string }) {
  const v = copy.verdict;
  const { level, blockers } = verdict(report);
  const { missing, partial } = gaps(report);
  // 兩次檢查的項目不一樣（例如這次才加上 AI 健檢）就不比結論，免得被看成變差了
  const before = previous && !compare(previous, report).scopeChanged ? verdict(previous).level : null;
  const names = (ks: string[]) => ks.map((k) => copy.categories[k]).join("、");

  return (
    <section aria-labelledby="verdict" className="flex flex-col gap-4 border-b border-border py-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <div className="min-w-0 flex-1 basis-80">
          <h2 id="verdict" className={`font-serif text-2xl font-black text-balance sm:text-3xl ${COLOR[level]}`}>{copy.sheet.overall}：{v.title[level]}</h2>
          <p className="mt-2 max-w-[60ch] leading-relaxed">{v.body[level](blockers.length)}</p>
          {before && before !== level && <p className="mt-1 text-sm text-muted">{v.changed(v.title[before], v.title[level])}</p>}
        </div>
        <Stamp level={level} />
      </div>

      {blockers.length > 0 && (
        <>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5">
            {blockers.slice(0, SHOW).map((f) => {
              const id = `finding-${report.findings.indexOf(f)}`;
              return (
                <li key={id}>
                  <a href={`#${id}`} className="font-bold underline decoration-border underline-offset-4 hover:decoration-current"
                    onClick={() => document.getElementById(id)?.setAttribute("open", "")}>{f.title}</a>
                  <span className="text-sm text-muted">（{copy.severities[f.severity]}・{copy.categories[f.category]}）</span>
                </li>
              );
            })}
          </ol>
          {blockers.length > SHOW && <p className="text-sm text-muted">{v.more(blockers.length - SHOW)}</p>}
          <div><CopyButton rx text={batchFixPrompt(context, blockers)} label={v.copy(blockers.length)} /></div>
        </>
      )}

      {missing.length > 0 && <p className="text-sm text-high">⚠ {v.missing(names(missing))}</p>}
      {partial.length > 0 && <p className="text-sm text-muted">{v.partial(names(partial))}</p>}
      <p className="text-xs text-muted">{v.note}</p>
    </section>
  );
}
