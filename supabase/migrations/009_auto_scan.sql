-- 自動健檢：使用者自己決定哪些 repo 要自動健檢（預設關）。
-- worker 每次執行時檢查：開了 auto_scan、主分支有新 commit、24 小時內沒自動健檢過 → 排一次（只跑規則掃描，不跑 AI）。
-- 回復：
--   drop policy if exists "toggle auto scan on own repo" on public.repos;
--   revoke update (auto_scan) on public.repos from authenticated;
--   alter table public.repos drop column if exists auto_scan;
--   alter table public.scans drop column if exists triggered_by;
alter table public.repos add column if not exists auto_scan boolean not null default false;

-- 每次健檢記下是怎麼開始的：manual＝按按鈕、auto＝自動
alter table public.scans add column if not exists triggered_by text not null default 'manual'
  check (triggered_by in ('manual', 'auto'));

-- 使用者只能開關「自己的 repo」的自動健檢，其他欄位一樣改不到（欄位層級權限）
create policy "toggle auto scan on own repo" on public.repos for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update (auto_scan) on public.repos to authenticated;

notify pgrst, 'reload schema';
