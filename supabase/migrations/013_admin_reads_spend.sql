-- 讓管理員在 /admin 看 AI 花費。只能看，不能改；一般使用者查到的是空的。
-- 回復：
--   drop policy "admin reads spend" on public.ai_spend;
--   revoke select on public.ai_spend from authenticated;
create policy "admin reads spend" on public.ai_spend
  for select to authenticated using ((select public.is_admin()));
grant select on public.ai_spend to authenticated;

notify pgrst, 'reload schema';
