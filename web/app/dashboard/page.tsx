import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { BuyAi } from "@/components/BuyAi";
import { DeleteMyData } from "@/components/DeleteMyData";
import { InstallGuide } from "@/components/InstallGuide";
import { RepoList } from "@/components/RepoList";
import { copy } from "@/lib/copy";
import { creditsLeft } from "@/lib/credits";
import { type HistoryScan, scoreHistory } from "@/lib/history";
import { createClient } from "@/lib/supabase/server";
import type { Order, Repo } from "@/lib/types";

export const dynamic = "force-dynamic";

const SLUG = process.env.NEXT_PUBLIC_GITHUB_APP_SLUG;

/** 帶上使用者的 GitHub 帳號 id，GitHub 會跳過「要裝在哪個帳號」那一頁，直接選 repo。 */
function installUrl(githubId: string | null) {
  return githubId && /^\d+$/.test(githubId)
    ? `https://github.com/apps/${SLUG}/installations/new/permissions?target_id=${githubId}`
    : `https://github.com/apps/${SLUG}/installations/new`;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const gh = user?.identities?.find((i) => i.provider === "github");
  const githubId = (gh?.identity_data?.provider_id as string | undefined) ?? gh?.id ?? null;

  const [{ data: installs }, full, { data: past }, { data: isAdmin }, { data: orderRows }, { data: profile }] = await Promise.all([
    // select("*")：migration 005 還沒跑時少一欄也不會讓整頁讀不到
    supabase.from("installations").select("*").order("created_at"),
    supabase.from("repos")
      .select("id, github_repo_id, full_name, language, auto_scan, last_scan:scans!repos_last_scan_fk(id, status, score, summary, category_scores, coverage, created_at, triggered_by, meta)")
      .order("full_name"),
    // 分數變化用；讀不到就只是不顯示變化，不影響清單（RLS：只查得到自己的）
    supabase.from("scans").select("id, repo_id, score, category_scores, coverage, created_at")
      .eq("status", "done").order("created_at", { ascending: false }).limit(200),
    supabase.rpc("is_admin"),   // 只決定要不要顯示連結，真正的限制在 middleware 與 RLS
    // 付費的次數；資料表還沒建（migration 011 還沒跑）時 data 是 null，整個付款區塊不顯示
    supabase.from("orders").select("trade_no, status, used_at, used_repo, recheck_used_at").order("created_at", { ascending: false }).limit(200),
    // 免費試用還在不在：只用來顯示，真正的判斷在 worker 與 claim_ai_credit
    supabase.from("profiles").select("ai_trial_used_at").maybeSingle(),
  ]);
  let repoRows: unknown[] | null = full.data;
  if (full.error) {
    // ★ 查詢失敗不可以當成「沒有 repo」：畫面會說「還沒有可以健檢的 repo」，而他的專案明明在。
    // 退回不含自動健檢欄位的查詢（例如 migration 009 還沒生效），清單照樣出來，只是沒有自動健檢。
    console.error("dashboard repos query failed, falling back:", full.error);
    repoRows = (await supabase.from("repos")
      .select("id, github_repo_id, full_name, language, last_scan:scans!repos_last_scan_fk(id, status, score, summary, category_scores, coverage, created_at)")
      .order("full_name")).data;
  }
  const repos = (repoRows ?? []) as unknown as Repo[];
  const pending = (installs ?? []).filter((i) => i.status === "pending");
  const rejected = (installs ?? []).filter((i) => i.status === "rejected");
  const hasActive = (installs ?? []).some((i) => i.status === "active");
  // 從 GitHub 調整完 repo 回來：worker 還沒同步完就顯示提示並自動更新（最多等 10 分鐘，避免永遠轉圈）
  const syncing = (installs ?? []).some((i) => i.status === "active" && i.sync_requested_at
    && Date.now() - new Date(i.sync_requested_at).getTime() < 600_000
    && (!i.repos_synced_at || new Date(i.repos_synced_at) < new Date(i.sync_requested_at)));
  const history = Object.fromEntries(repos.map((r) => [r.id, scoreHistory(((past ?? []) as HistoryScan[]).filter((s) => s.repo_id === r.id))]));
  const orders = orderRows as Order[] | null;
  const orderStatus = orders?.find((o) => o.trade_no === params.order)?.status ?? null;
  const d = copy.dashboard;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-black sm:text-5xl">{d.title}</h1>
        </div>
        <div className="flex items-center gap-4 text-sm">
          {isAdmin === true && <Link href="/admin" className="text-primary hover:underline">{copy.admin.nav}</Link>}
          <Link href="/security" className="text-muted hover:text-text">{d.security}</Link>
          <form action="/auth/logout" method="post">
            <button className="text-muted hover:text-text">{d.logout}</button>
          </form>
        </div>
      </header>

      {params.delete_error && (
        <p role="alert" className="rounded-card border border-critical/60 bg-surface p-4 text-sm text-critical">{copy.errors.deleteFailed}</p>
      )}

      {!hasActive && pending.length === 0 && <InstallGuide installUrl={installUrl(githubId)} />}
      {pending.length > 0 && (
        <p className="flex items-center gap-3 rounded-card border border-primary/50 bg-surface p-4 text-sm">
          <span aria-hidden className="inline-block h-2 w-2 animate-pulse rounded-full bg-primary" />
          {d.pending}
          <AutoRefresh />
        </p>
      )}
      {syncing && (
        <p className="flex items-center gap-3 rounded-card border border-primary/50 bg-surface p-4 text-sm">
          <span aria-hidden className="inline-block h-2 w-2 animate-pulse rounded-full bg-primary" />
          {d.syncing}
          <AutoRefresh />
        </p>
      )}
      {rejected.map((i) => (
        <p key={i.id} role="alert" className="rounded-card border border-critical/60 bg-surface p-4 text-sm">
          <span className="text-critical">{d.rejected}</span>{i.note}
        </p>
      ))}

      {orderStatus === "pending" && <AutoRefresh maxMs={120_000} />}
      {hasActive && orders && <BuyAi {...creditsLeft(orders)} orderStatus={orderStatus}
        repoNames={Object.fromEntries(repos.map((r) => [r.github_repo_id, r.full_name]))} />}
      {hasActive && repos.length > 0 && <RepoList repos={repos} history={history} aiEnabled={process.env.NEXT_PUBLIC_AI_ENABLED === "true"}
        trial={!!profile && !profile.ai_trial_used_at} />}
      {hasActive && repos.length === 0 && <p className="text-muted">{d.noRepos}</p>}
      {hasActive && (
        <a href={installUrl(githubId)}
          className="inline-flex items-center gap-2 self-start rounded-md border border-primary px-4 py-2.5 font-semibold text-primary transition hover:bg-primary/10">
          <span aria-hidden className="text-lg leading-none">＋</span>{d.manage}
        </a>
      )}

      {(installs ?? []).length > 0 && <DeleteMyData />}
    </>
  );
}
