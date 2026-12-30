import Link from "next/link";
import { AiSpend } from "@/components/AiSpend";
import { AiTesters } from "@/components/AiTesters";
import { copy } from "@/lib/copy";
import { monthStart } from "@/lib/spend";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// 誰能進來由 middleware.ts 擋；就算繞過，資料庫的 RLS 也不會給名單和花費。
export default async function Admin() {
  const supabase = await createClient();
  const now = Date.now();
  const [{ data, error }, spend] = await Promise.all([
    supabase.from("ai_testers").select("github_login, created_at").order("created_at", { ascending: false }),
    supabase.from("ai_spend").select("created_at, free, twd", { count: "exact" }).gte("created_at", monthStart(now)).order("created_at", { ascending: false }),
  ]);
  const a = copy.admin;
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-primary">{copy.brand}</div>
          <h1 className="text-3xl font-bold">{a.title}</h1>
        </div>
        <Link href="/dashboard" className="text-sm text-muted hover:text-text">{a.back}</Link>
      </header>
      <AiSpend rows={spend.error ? null : spend.data} partial={(spend.count ?? 0) > (spend.data?.length ?? 0)} now={now} />
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">{a.testers}</h2>
        <p className="text-muted">{a.lead}</p>
      </div>
      {/* 讀不到不可以顯示成「名單是空的」 */}
      {error ? (
        <p role="alert" className="rounded-card border border-critical/60 bg-surface p-4 text-sm text-critical">{a.loadFailed}</p>
      ) : (
        <AiTesters initial={data ?? []} />
      )}
    </>
  );
}
