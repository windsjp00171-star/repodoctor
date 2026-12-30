-- 每次 AI 健檢花了多少錢，用來擋「免費的 AI 健檢」每天的花費上限（worker/config.py 的 FREE_AI_TWD_PER_DAY）。
-- 為什麼不直接加總 scans：scans 會跟著帳號或 GitHub 安裝一起刪除，刪掉重來就能繞過上限。
-- 這張表只記時間、金額、是不是免費的，不記是誰、哪個專案。只有 worker 碰得到。
-- 回復（先把 AI_FREE_TRIAL 關掉）：
--   drop table public.ai_spend;
create table public.ai_spend (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  free        boolean not null,                          -- 免費試用與受邀＝true；付費與付費複檢＝false
  twd         numeric(8,2) not null check (twd >= 0)     -- 開始前先記單次上限，做完改成實際花費
);
alter table public.ai_spend enable row level security;
revoke all on public.ai_spend from anon, authenticated;
grant all on public.ai_spend to service_role;

notify pgrst, 'reload schema';
