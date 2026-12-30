import Link from "next/link";
import { AiTesters } from "@/components/AiTesters";
import { copy } from "@/lib/copy";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// 誰能進來由 middleware.ts 擋；就算繞過，資料庫的 RLS 也不會給名單。
export default async function Admin() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ai_testers").select("github_login, created_at").order("created_at", { ascending: false });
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
      <p className="text-muted">{a.lead}</p>
      {/* 讀不到不可以顯示成「名單是空的」 */}
      {error ? (
        <p role="alert" className="rounded-card border border-critical/60 bg-surface p-4 text-sm text-critical">{a.loadFailed}</p>
      ) : (
        <AiTesters initial={data ?? []} />
      )}
    </>
  );
}
