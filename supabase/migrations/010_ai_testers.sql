-- AI 健檢的受邀名單：管理員在網站上新增、移除，不用再去改 GitHub secret。
-- 第一位管理員要自己在 SQL Editor 加（見 docs/SETUP.md 第 7 節）
-- 復原：
--   drop table if exists public.ai_testers;
--   drop function if exists public.is_admin();
--   drop table if exists public.app_admins;

-- 誰是管理員。網站完全寫不到，只能在 SQL Editor 加
create table public.app_admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;
grant all on public.app_admins to service_role;

-- 只回答「現在登入的人是不是管理員」，不會透露管理員是誰
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- 受邀名單：只存 GitHub 帳號（一律小寫），對方還沒註冊也能先加
create table public.ai_testers (
  github_login  text primary key check (github_login ~ '^[a-z0-9][a-z0-9-]{0,38}$'),
  created_at    timestamptz not null default now()
);
alter table public.ai_testers enable row level security;
create policy "admin reads testers"   on public.ai_testers for select to authenticated using ((select public.is_admin()));
create policy "admin adds testers"    on public.ai_testers for insert to authenticated with check ((select public.is_admin()));
create policy "admin removes testers" on public.ai_testers for delete to authenticated using ((select public.is_admin()));
revoke all on public.ai_testers from anon, authenticated;
grant select, delete on public.ai_testers to authenticated;
grant insert (github_login) on public.ai_testers to authenticated;
grant all on public.ai_testers to service_role;

notify pgrst, 'reload schema';
