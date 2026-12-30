"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { copy } from "@/lib/copy";
import { parseRepoInput } from "@/lib/quick";
import { createClient } from "@/lib/supabase/client";

/** 首頁的免登入秒檢：貼上公開 repo 網址就開始，不用登入。 */
export function QuickScanForm({ label, hero = false }: { label?: string; hero?: boolean } = {}) {
  const q = copy.quick;
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = parseRepoInput(value);
    if (!name) return setError(q.invalid);
    setBusy(true);
    setError(null);
    // 先問 GitHub 這個 repo 是不是公開的：私人或打錯的話當場就講，不要讓人排隊半分鐘才知道，也不浪費每天的名額。
    // 只有明確的 404 才擋；GitHub 限流、網路不通時照常送出，交給健檢主機判斷。
    try {
      const gh = await fetch(`https://api.github.com/repos/${name}`, {
        headers: { Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(4000),   // GitHub 慢的時候不可以讓按鈕卡住
      });
      if (gh.status === 404) {
        setBusy(false);
        return setError(q.notPublic);
      }
    } catch {
      /* 連不到 GitHub 或逾時：照常送出 */
    }
    const { data, error } = await createClient().rpc("request_quick_scan", { repo: name });
    if (error || !data) {
      setBusy(false);
      return setError(/daily_limit/.test(error?.message ?? "") ? q.dailyLimit : q.failed);
    }
    router.push(`/quick/${data}`);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="border-2 border-text bg-surface">
      <label htmlFor="quick-repo" className="block border-b-2 border-text bg-bg/50 px-4 py-2 text-sm font-bold">{label ?? q.label}</label>
      <div className="flex flex-col sm:flex-row">
        <input id="quick-repo" value={value} onChange={(e) => setValue(e.target.value)} inputMode="url" autoComplete="off"
          placeholder={q.placeholder}
          className={`min-w-0 flex-1 bg-surface px-4 font-mono placeholder:text-muted focus-visible:-outline-offset-2 ${hero ? "py-3 text-base" : "py-2.5 text-sm"}`} />
        <button disabled={busy}
          className={`bg-primary px-6 font-semibold text-surface transition hover:brightness-110 disabled:opacity-60 ${hero ? "py-3 text-lg" : "py-2.5"}`}>
          {busy ? q.sending : q.button}
        </button>
      </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-critical">
          {error}
          {error === q.notPublic && <> <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">{q.privateCta} →</Link></>}
        </p>
      ) : <p className="text-xs text-muted">{q.note}</p>}
    </form>
  );
}
