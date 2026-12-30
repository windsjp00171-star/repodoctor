"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { copy } from "@/lib/copy";
import { authUnchecked, repoState, type RepoState } from "@/lib/history";
import { shortTime } from "@/lib/receipt";
import { createClient } from "@/lib/supabase/client";
import type { Repo } from "@/lib/types";
import { Score } from "./Score";

const COLOR: Record<RepoState, string> = {
  abnormal: "text-critical", failed: "text-critical", watch: "text-high", partial: "text-high",
  normal: "text-healthy", running: "text-rx", never: "text-muted",
};
// 需要處理的排前面，同一組照名稱
const ORDER: RepoState[] = ["abnormal", "failed", "running", "watch", "partial", "normal", "never"];

export function RepoList({ repos, history, aiEnabled, trial }: { repos: Repo[]; history: Record<string, number[]>; aiEnabled: boolean; trial: boolean }) {
  const p = copy.projects;
  const router = useRouter();
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [autoOn, setAutoOn] = useState<Record<string, boolean>>(() => Object.fromEntries(repos.map((r) => [r.id, !!r.auto_scan])));

  async function toggleAuto(repoId: string, on: boolean) {
    setAutoOn((m) => ({ ...m, [repoId]: on }));
    setError(null);
    // RLS ＋欄位權限：只能改自己 repo 的 auto_scan 這一欄
    const { error: err } = await createClient().from("repos").update({ auto_scan: on }).eq("id", repoId);
    if (err) {
      setAutoOn((m) => ({ ...m, [repoId]: !on }));   // 沒存到就退回去，不要讓畫面說謊
      setError(copy.projects.autoFailed);
    }
  }

  async function start(repoId: string) {
    setBusy(repoId);
    setError(null);
    // RLS 保證只能對自己的 repo 發起；status、分數等欄位使用者寫不了
    const { data, error: err } = await createClient().from("scans").insert({ repo_id: repoId, use_ai: ai && aiEnabled }).select("id").single();
    if (err || !data) {
      setError(copy.errors.startFailed);
      setBusy(null);
      return;
    }
    router.push(`/scans/${data.id}`);
  }

  const rows = repos.map((r) => ({ r, state: repoState(r.last_scan) })).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const abnormal = rows.filter((x) => x.state === "abnormal").length;

  return (
    <section className="sheet px-4 py-6 sm:px-10 sm:py-9">
      <p className="font-serif text-xl font-black sm:text-2xl">{p.overview(repos.length, abnormal)}</p>
      <div className="mt-4 flex flex-col gap-1 rounded-card bg-bg/50 p-4 text-sm leading-relaxed">
        <label className={`flex items-start gap-3 ${aiEnabled ? "" : "text-muted"}`}>
          <input id="use-ai" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={ai} disabled={!aiEnabled} onChange={(e) => setAi(e.target.checked)} />
          <span><span className="font-bold">{copy.ai.label}</span><span className="block text-muted">{!aiEnabled ? copy.ai.noKey : trial ? copy.ai.trial : copy.ai.hint}</span></span>
        </label>
        <a href="/#compare" className="self-start pl-8 text-primary underline underline-offset-4">{copy.compare.link}</a>
      </div>
      {error && <p role="alert" className="mt-4 rounded-card border border-critical px-4 py-3 text-sm text-critical">{error}</p>}

      <ul className="mt-6 border-t border-text">
        {rows.map(({ r, state }) => {
          const last = r.last_scan;
          const done = last?.status === "done";
          const scores = done ? history[r.id] ?? [] : [];
          const delta = scores.length > 1 ? scores[scores.length - 1] - scores[scores.length - 2] : null;
          const [owner, ...name] = r.full_name.split("/");
          return (
            <li key={r.id} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-3 border-b border-border py-5 md:grid-cols-[4.5rem_1fr_10rem_auto]">
              <p className={`text-lg font-bold ${COLOR[state]}`}>{p.states[state]}</p>
              <div className="order-first col-span-2 min-w-0 md:order-none md:col-span-1">
                {/* 名稱要完整顯示：只看到前幾個字分不出是哪個專案 */}
                <h2 className="text-lg font-bold leading-snug [overflow-wrap:anywhere]"><span className="block text-xs font-normal text-muted">{owner}/</span>{name.join("/")}</h2>
                <p className="mt-0.5 text-sm text-muted">
                  {!last ? p.never
                    : done ? `${p.lastScan} ${shortTime(last.created_at)}`
                    : copy.dashboard[last.status as "queued" | "running" | "failed"]}
                  {last?.triggered_by === "auto" && `（${p.autoTag}）`}
                </p>
                {done && last.summary && (last.summary.critical > 0 || last.summary.high > 0) && (
                  <p className="text-sm font-bold text-critical">{p.serious(last.summary.critical, last.summary.high)}</p>
                )}
                {done && authUnchecked(last) && <p className="text-sm text-high">{p.authUnchecked}</p>}
                {done && last.triggered_by === "auto" && (last.meta?.new_serious ?? 0) > 0 && (
                  <Link href={`/scans/${last.id}`} role="alert" className="block text-sm font-bold text-critical underline underline-offset-4">
                    {p.autoAlert(last.meta!.new_serious!)}
                  </Link>
                )}
              </div>
              <div className="text-right md:text-left">
                <Score value={done ? last.score : null} className="text-4xl leading-none" />
                {scores.length > 1 && (
                  <p className="mt-1 text-xs tabular-nums text-muted">
                    <span className="sr-only">{p.history}</span>{scores.join(" → ")}
                    {delta !== null && <span className={`block font-bold ${delta > 0 ? "text-healthy" : delta < 0 ? "text-critical" : ""}`}>{p.delta(delta)}</span>}
                  </p>
                )}
              </div>
              <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-2 md:col-span-1 md:w-52">
                <button type="button" onClick={() => start(r.id)} disabled={busy !== null || state === "running"}
                  className="rounded-md bg-primary px-4 py-2 text-sm font-bold text-surface transition hover:brightness-110 disabled:opacity-60">
                  {busy === r.id ? p.starting : last ? p.again : p.start}
                </button>
                {last && (
                  <Link href={`/scans/${last.id}`} className="py-2 text-sm font-bold text-primary underline underline-offset-4">
                    {state === "running" ? p.viewProgress : state === "failed" ? p.viewReason : p.view}
                  </Link>
                )}
                <label className="flex w-full items-center gap-2 text-sm text-muted">
                  <input type="checkbox" className="h-5 w-5" checked={!!autoOn[r.id]} onChange={(e) => toggleAuto(r.id, e.target.checked)} />
                  {p.auto}<span className="sr-only">：{r.full_name}</span>
                </label>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="pt-4 text-xs leading-relaxed text-muted">{p.autoHint}</p>
    </section>
  );
}
