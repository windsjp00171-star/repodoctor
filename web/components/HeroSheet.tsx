import Link from "next/link";
import { copy } from "@/lib/copy";
import { demoReport } from "@/lib/demo";
import { verdict } from "@/lib/verdict";
import { ResultTable } from "./ResultTable";
import { Stamp } from "./Stamp";

/** 首頁右邊的健檢報告書：直接用 /demo 那一份假資料（只有一份來源，範例報告改了這裡跟著變）。 */
export function HeroSheet() {
  const h = copy.landing.preview;
  const s = copy.sheet;
  const { level, blockers } = verdict(demoReport);
  return (
    <figure className="sheet min-w-0 p-5 sm:p-8">
      <figcaption className="flex items-end justify-between gap-3 border-b-[3px] border-double border-text pb-3">
        <span className="font-serif text-2xl font-black tracking-[0.12em]">{s.title}</span>
        <span className="text-xs text-muted">{h.tag}</span>
      </figcaption>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 border-b border-border py-2.5 text-sm">
        <div><dt className="inline text-muted">{s.project}</dt> <dd className="inline">{demoReport.project}</dd></div>
        <div><dt className="inline text-muted">{h.scoreLabel}</dt> <dd className="inline font-bold tabular-nums text-critical">{demoReport.score}</dd></div>
      </dl>
      <ResultTable report={demoReport} compact />
      <div className="flex items-center justify-between gap-4 pt-5">
        <div className="min-w-0 text-sm leading-relaxed">
          <p className="font-bold">{s.overall}：{copy.verdict.title[level]}</p>
          <p>{copy.verdict.body[level](blockers.length)}</p>
        </div>
        <Stamp level={level} />
      </div>
      <Link href="/demo" className="mt-4 inline-block text-sm font-medium text-primary underline underline-offset-4">{h.full}</Link>
    </figure>
  );
}
