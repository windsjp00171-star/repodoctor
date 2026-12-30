"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { batchFixPrompt, copy, scoreContext } from "@/lib/copy";
import { type Previous, rulesOnly } from "@/lib/improve";
import type { Receipt } from "@/lib/receipt";
import { CONTACT_URL } from "@/lib/legal";
import type { Report } from "@/lib/types";
import { BadgePanel } from "./BadgePanel";
import { CopyButton } from "./CopyButton";
import { FindingCard } from "./FindingCard";
import { ImprovePanel } from "./ImprovePanel";
import { ReceiptPanel } from "./ReceiptPanel";
import { ScoreRing } from "./ScoreRing";

const AI_CATS = new Set(["auth", "drift"]);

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

  const critical = report.findings.filter((f) => f.severity === "critical");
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

  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        {quick ? <span /> : <Link href="/dashboard" className="text-muted hover:text-text">← {copy.report.back}</Link>}
        <div className="flex items-center gap-2">
          <div role="group" aria-label="報告模式" className="inline-flex rounded-full border border-border p-1">
            {[false, true].map((adv) => (
              <button key={String(adv)} type="button" aria-pressed={advanced === adv} onClick={() => setMode(adv)}
                className={`rounded-full px-3 py-1 ${advanced === adv ? "bg-primary/10 text-primary" : "text-muted"}`}>
                {adv ? copy.report.advanced : copy.report.plain}
              </button>
            ))}
          </div>
          {!quick && onRescan && (
            <button type="button" onClick={rescan} disabled={rescanning}
              className="rounded-md border border-border px-3 py-1.5 text-muted hover:text-text disabled:opacity-50">
              {copy.report.rescan}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <ScoreRing score={report.score} size={140} />
        <div className="min-w-0 flex-1">
          <div className="font-mono text-xs uppercase tracking-[0.14em] text-primary">{copy.report.score}</div>
          <h1 className="break-words text-3xl font-bold">
            {report.project.split(/(?<=[/\-_.])/).map((part, i) => <span key={i}>{part}<wbr /></span>)}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {report.files_scanned} 個檔案{report.languages.length ? `・${report.languages.join("、")}` : ""}・緊急{" "}
            {report.summary.critical}・高 {report.summary.high}・中 {report.summary.medium}・低 {report.summary.low}
          </p>
          {unchecked.length > 0 && (
            <p className="mt-2 text-sm text-high">⚠ {copy.report.unchecked(unchecked.join("、"))}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {Object.entries(copy.categories).map(([k, label]) => {
          const v = report.category_scores[k];
          const st = covStatus(k);
          const note =
            v == null
              ? st === "failed" ? copy.report.failed : AI_CATS.has(k) && st === "skipped" ? copy.report.needsAi : copy.report.notApplicable
              : k === "duplication" && rulesOnly(report) ? copy.report.rulesOnly
              : st === "partial" ? copy.report.partial
              : k === "secrets" && report.coverage.secrets?.ignored?.length ? copy.report.ignoredExamples(report.coverage.secrets.ignored.length)
              : null;
          return (
            <div key={k} className="flex flex-col items-center gap-1 rounded-card border border-border bg-surface p-3 text-center">
              <ScoreRing score={v} size={56} label={label} />
              <div className="text-xs">{label}</div>
              {note && <div className="text-[11px] text-muted">{note}</div>}
            </div>
          );
        })}
      </div>

      {incomplete.length > 0 && (
        <details className="-mt-4 text-sm text-muted">
          <summary className="cursor-pointer">{copy.report.incompleteTitle}</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
            {incomplete.map(([k, label]) => <li key={k} className="break-words">{label}：{report.coverage[k].note}</li>)}
          </ul>
        </details>
      )}

      {aiSkipped && (
        <p className="-mt-4 text-xs text-muted">
          {copy.report.needsAi}：{quick ? copy.report.aiQuick : copy.report.aiInvite}{" "}
          <a href={CONTACT_URL} target="_blank" rel="noopener" className="text-primary underline-offset-4 hover:underline">{copy.report.aiAsk}</a>
        </p>
      )}

      {expired && (
        <p role="status" className="rounded-card border border-border bg-surface p-4 text-sm text-muted">{copy.report.expired}</p>
      )}

      {!expired && <ImprovePanel report={report} previous={previous} quick={quick} />}

      {!expired && report.findings.length > 1 && (
        <div className={`flex flex-col gap-3 rounded-card border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between ${critical.length ? "border-critical/60" : "border-border"}`}>
          <p className="text-sm sm:min-w-0 sm:flex-1">{copy.report.batchNote(report.findings.length)}</p>
          <div className="flex flex-wrap gap-2">
            {critical.length > 0 && critical.length < report.findings.length && (
              <CopyButton text={batchFixPrompt(context, critical)} label={copy.report.batchCritical(critical.length)} />
            )}
            <CopyButton text={batchFixPrompt(context, report.findings)} label={copy.report.batchAll(report.findings.length)} />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {report.findings.map((f, i) => (
          <FindingCard key={f.fingerprint + i} f={f} advanced={advanced} open={i === 0} context={context} />
        ))}
      </div>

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
