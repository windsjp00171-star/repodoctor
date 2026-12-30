"use client";
import { batchFixPrompt, copy } from "@/lib/copy";
import { compare, type Previous } from "@/lib/improve";
import type { Report } from "@/lib/types";
import { gaps, verdict, type VerdictLevel } from "@/lib/verdict";
import { CopyButton } from "./CopyButton";

const STYLE: Record<VerdictLevel, { box: string; text: string; icon: string }> = {
  stop: { box: "border-critical", text: "text-critical", icon: "▲" },
  fix: { box: "border-high", text: "text-high", icon: "●" },
  partial: { box: "border-primary/60", text: "text-primary", icon: "◐" },
  unknown: { box: "border-border", text: "text-text", icon: "?" },
  ready: { box: "border-healthy", text: "text-healthy", icon: "✓" },
};
const SHOW = 3;

/** 報告最上面的一句結論：能不能上線、最該先修哪幾件。 */
export function VerdictPanel({ report, previous, context }: { report: Report; previous: Previous | null; context: string }) {
  const v = copy.verdict;
  const { level, blockers } = verdict(report);
  const { missing, partial } = gaps(report);
  // 兩次檢查的項目不一樣（例如這次才加上 AI 健檢）就不比結論，免得被看成變差了
  const before = previous && !compare(previous, report).scopeChanged ? verdict(previous).level : null;
  const names = (ks: string[]) => ks.map((k) => copy.categories[k]).join("、");
  const s = STYLE[level];

  return (
    <section aria-labelledby="verdict" className={`flex flex-col gap-3 rounded-card border-2 bg-surface p-5 ${s.box}`}>
      <p className="text-sm text-muted">{v.label}</p>
      <h2 id="verdict" className={`text-2xl font-bold text-balance ${s.text}`}><span aria-hidden>{s.icon} </span>{v.title[level]}</h2>
      <p className="leading-relaxed">{v.body[level](blockers.length)}</p>
      {before && before !== level && <p className="text-sm text-muted">{v.changed(v.title[before], v.title[level])}</p>}

      {blockers.length > 0 && (
        <>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5">
            {blockers.slice(0, SHOW).map((f) => {
              const id = `finding-${report.findings.indexOf(f)}`;
              return (
                <li key={id}>
                  <a href={`#${id}`} className="font-semibold underline-offset-4 hover:underline"
                    onClick={() => document.getElementById(id)?.setAttribute("open", "")}>{f.title}</a>
                  <span className="text-sm text-muted">（{copy.severities[f.severity]}・{copy.categories[f.category]}）</span>
                </li>
              );
            })}
          </ol>
          {blockers.length > SHOW && <p className="text-sm text-muted">{v.more(blockers.length - SHOW)}</p>}
          <div><CopyButton text={batchFixPrompt(context, blockers)} label={v.copy(blockers.length)} /></div>
        </>
      )}

      {missing.length > 0 && <p className="text-sm text-high">⚠ {v.missing(names(missing))}</p>}
      {partial.length > 0 && <p className="text-sm text-muted">{v.partial(names(partial))}</p>}
      <p className="text-xs text-muted">{v.note}</p>
    </section>
  );
}
