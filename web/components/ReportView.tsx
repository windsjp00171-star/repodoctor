"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { batchFixPrompt, copy, scoreContext } from "@/lib/copy";
import { type Previous, rulesOnly } from "@/lib/improve";
import type { Receipt } from "@/lib/receipt";
import { CONTACT_URL } from "@/lib/legal";
import type { Report, Severity } from "@/lib/types";
import { BadgePanel } from "./BadgePanel";
import { CopyButton } from "./CopyButton";
import { FindingCard } from "./FindingCard";
import { ImprovePanel } from "./ImprovePanel";
import { ReceiptPanel } from "./ReceiptPanel";
import { ResultTable } from "./ResultTable";
import { VerdictPanel } from "./VerdictPanel";

const AI_CATS = new Set(["auth", "drift"]);
const scoreColor = (n: number | null) => (n == null ? "text-muted" : n < 60 ? "text-critical" : n < 80 ? "text-high" : "text-healthy");

export function ReportView({ report, previous, onRescan, expired = false, repoId, receipt, quick = false }: {
  report: Report; previous: Previous | null; onRescan?: () => Promise<void>; expired?: boolean;
  quick?: boolean;  // 免登入秒檢：沒有專案列表、沒有上一次可比，不顯示做不到的按鈕
  repoId?: string;  // 有給才顯示「健檢徽章」（範例報告不給）
  receipt?: Receipt;  // 這次健檢的資料處理紀錄
}) {
  const [advanced, setAdvanced] = useState(false);
  const [rescanning, setRescanning] = useState(false);
  useEffect(() => {
    try {
      setAdvanced(localStorage.getItem("rd-mode") === "advanced");
    } catch {
      /* 無痕模式 */
    }
  }, []);
  const setMode = (adv: boolean) => {
    setAdvanced(adv);
    try {
      localStorage.setItem("rd-mode", adv ? "advanced" : "plain");
    } catch {
      /* 無痕模式 */
    }
  };
  async function rescan() {
    if (!onRescan) return;
    setRescanning(true);
    await onRescan();
    setRescanning(false);
  }

  const context = scoreContext(report);
  const cost = report.cost;
  const covStatus = (k: string) => report.coverage[k]?.status;
  // 沒有檢查到的類別（分數是 null 而且不是「不適用」）：分數旁邊要講出來，不然 100 分會被讀成「全部都沒問題」
  const unchecked = Object.entries(copy.categories)
    .filter(([k]) => report.category_scores[k] == null && ["skipped", "failed"].includes(covStatus(k) ?? ""))
    .map(([, label]) => label);
  const incomplete = Object.entries(copy.categories)
    .filter(([k]) => covStatus(k) === "failed" || (covStatus(k) === "partial" && !(k === "duplication" && rulesOnly(report))));
  const aiSkipped = [...AI_CATS].some((k) => covStatus(k) === "skipped");

  const s = copy.sheet;
  const meta: [string, string][] = [
    [s.files, s.filesCount(report.files_scanned)],
    ...(report.languages.length ? [[s.languages, report.languages.join("、")] as [string, string]] : []),
    [s.counts, Object.entries(copy.severities).map(([k, label]) => `${label} ${report.summary[k as Severity]}`).join("・")],
  ];

  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        {quick ? <span /> : <Link href="/dashboard" className="text-muted hover:text-text">← {copy.report.back}</Link>}
        <div className="flex items-center gap-2">
          <div role="group" aria-label="報告模式" className="inline-flex rounded-full border border-border bg-surface p-1">
            {[false, true].map((adv) => (
              <button key={String(adv)} type="button" aria-pressed={advanced === adv} onClick={() => setMode(adv)}
                className={`rounded-full px-3 py-1 ${advanced === adv ? "bg-primary font-bold text-surface" : "text-muted"}`}>
                {adv ? copy.report.advanced : copy.report.plain}
              </button>
            ))}
          </div>
          {!quick && onRescan && (
            <button type="button" onClick={rescan} disabled={rescanning}
              className="rounded-md border border-primary bg-surface px-3 py-1.5 font-bold text-primary hover:bg-primary/10 disabled:opacity-50">
              {copy.report.rescan}
            </button>
          )}
        </div>
      </div>

      <article className="sheet px-4 py-6 sm:px-10 sm:py-9">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b-[3px] border-double border-text pb-4">
          <div className="min-w-0">
            <p className="font-serif text-lg font-black tracking-[0.12em] text-muted">{s.title}</p>
            <h1 className="break-words font-serif text-2xl font-black sm:text-4xl">
              {report.project.split(/(?<=[/\-_.])/).map((part, i) => <span key={i}>{part}<wbr /></span>)}
            </h1>
          </div>
          <p className="whitespace-nowrap">
            <span className="text-sm text-muted">{copy.report.score} </span>
            <span className={`font-serif text-5xl font-black tabular-nums ${scoreColor(report.score)}`}>{report.score ?? "—"}</span>
            <span className="text-sm text-muted"> / 100</span>
          </p>
        </header>
        <dl className="flex flex-wrap gap-x-8 gap-y-1 border-b border-border py-3 text-sm">
          {meta.map(([k, v]) => <div key={k}><dt className="inline text-muted">{k}</dt> <dd className="inline">{v}</dd></div>)}
        </dl>
        {!expired && <VerdictPanel report={report} previous={previous} context={context} />}
        {unchecked.length > 0 && (
          <p className="pt-4 text-sm text-high">⚠ {copy.report.unchecked(unchecked.join("、"))}</p>
        )}
        <div className="pt-3"><ResultTable report={report} expired={expired} /></div>
        {incomplete.length > 0 && (
          <details className="mt-4 text-sm text-muted">
            <summary className="cursor-pointer">{copy.report.incompleteTitle}</summary>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
              {incomplete.map(([k, label]) => <li key={k} className="break-words">{label}：{report.coverage[k].note}</li>)}
            </ul>
          </details>
        )}

        {aiSkipped && (
          <p className="mt-4 text-xs text-muted">
            {copy.report.needsAi}：{quick ? copy.report.aiQuick : copy.report.aiInvite}{" "}
            <a href={CONTACT_URL} target="_blank" rel="noopener" className="text-primary underline-offset-4 hover:underline">{copy.report.aiAsk}</a>
          </p>
        )}
      </article>

      {expired && (
        <p role="status" className="rounded-card border border-border bg-surface p-4 text-sm text-muted">{copy.report.expired}</p>
      )}

      {report.findings.length > 0 && (
        <section aria-labelledby="findings" className="sheet px-4 py-6 sm:px-10 sm:py-9">
          <h2 id="findings" className="font-serif text-2xl font-black sm:text-3xl">{s.findings}</h2>
          {report.findings.length > 1 && (
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
              <p className="max-w-[60ch] text-sm leading-relaxed text-muted">{copy.report.batchNote(report.findings.length)}</p>
              <div className="shrink-0"><CopyButton rx text={batchFixPrompt(context, report.findings)} label={copy.report.batchAll(report.findings.length)} /></div>
            </div>
          )}
          <div className="mt-5 border-t border-text">
            {report.findings.map((f, i) => (
              <FindingCard key={f.fingerprint + i} id={`finding-${i}`} f={f} advanced={advanced} open={i === 0} context={context} />
            ))}
          </div>
        </section>
      )}

      {!expired && <ImprovePanel report={report} previous={previous} quick={quick} />}

      {repoId && <BadgePanel repoId={repoId} passed={report.summary.critical === 0} />}

      {receipt && <ReceiptPanel receipt={receipt} />}

      <footer className="flex flex-col gap-1 border-t border-border pt-4 text-xs text-muted">
        <p>
          {cost.cost_usd > 0
            ? `${copy.report.cost}：NT$${cost.cost_twd}（US$${cost.cost_usd.toFixed(4)}，${(cost.input_tokens + cost.output_tokens).toLocaleString()} token）`
            : copy.report.free}
        </p>
        <p>{copy.report.keyNote} <Link href="/security" className="text-primary underline-offset-4 hover:underline">{copy.dashboard.security}</Link></p>
        <p>{copy.report.scoreNote}</p>
      </footer>
    </section>
  );
}
