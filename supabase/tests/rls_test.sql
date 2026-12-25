-- RLS 與欄位權限的測試。跑法見 supabase/tests/run.sh。
-- 每一段都是「使用者想做一件不該做的事 → 必須失敗」或「該做的事 → 必須成功」。
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- 兩個使用者（identity 先建，trigger 才讀得到 github_login）
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

-- service role（worker）建資料
set role service_role;
insert into public.installations (id, user_id, github_installation_id, status)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 111, 'active'),
         ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 222, 'active');
insert into public.repos (id, user_id, installation_id, github_repo_id, full_name)
  values ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 1, 'a/app'),
         ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 2, 'b/app');
reset role;

create function pg_temp.expect_fail(sql text, why text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'SHOULD HAVE FAILED: %', why;
exception when others then
  if sqlerrm like 'SHOULD HAVE FAILED%' then raise; end if;
end $$;

-- 以使用者 A 的身分
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

-- ✔ 只看得到自己的 repo
do $$ begin
  if (select count(*) from public.repos) <> 1 then raise exception 'A should see exactly 1 repo'; end if;
end $$;

-- ✔ 可以對自己的 repo 發起健檢，status 一律 queued
insert into public.scans (repo_id, use_ai) values ('20000000-0000-0000-0000-00000000000a', false);
do $$ begin
  if (select status from public.scans) <> 'queued' then raise exception 'new scan must be queued'; end if;
end $$;

-- ✘ 不能對別人的 repo 發起健檢
select pg_temp.expect_fail($$insert into public.scans (repo_id) values ('20000000-0000-0000-0000-00000000000b')$$, 'scan on B''s repo');
-- ✘ 不能自己把健檢標成完成、填分數
select pg_temp.expect_fail($$insert into public.scans (repo_id, status, score) values ('20000000-0000-0000-0000-00000000000a', 'done', 100)$$, 'set status/score');
select pg_temp.expect_fail($$update public.scans set score = 100$$, 'update score');
-- ✘ 不能替別人新增安裝
select pg_temp.expect_fail($$insert into public.installations (user_id, github_installation_id) values ('00000000-0000-0000-0000-00000000000b', 999)$$, 'installation for B');
-- ✘ 不能自己把安裝標成 active
select pg_temp.expect_fail($$insert into public.installations (github_installation_id, status) values (999, 'active')$$, 'self-activate installation');
-- ✔ 可以新增自己的安裝（pending，等 worker 驗證）
insert into public.installations (github_installation_id) values (333);
do $$ begin
  if (select status from public.installations where github_installation_id = 333) <> 'pending' then raise exception 'must be pending'; end if;
end $$;
-- ✘ 不能自己新增 repo、寫 findings、改方案
select pg_temp.expect_fail($$insert into public.repos (user_id, installation_id, github_repo_id, full_name) values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000b', 9, 'b/secret')$$, 'insert repo');
select pg_temp.expect_fail($$insert into public.findings (scan_id, user_id, category, severity, title, plain_explanation, advanced_explanation, fix_prompt, fingerprint) select id, user_id, 'x','low','t','p','a','f','fp' from public.scans limit 1$$, 'insert finding');
select pg_temp.expect_fail($$update public.profiles set plan = 'pro'$$, 'upgrade own plan');
-- ✔ 可以開關自己 repo 的自動健檢（009）
update public.repos set auto_scan = true where id = '20000000-0000-0000-0000-00000000000a';
-- ✘ 但 repo 的其他欄位一樣改不到
select pg_temp.expect_fail($$update public.repos set full_name = 'a/hacked' where id = '20000000-0000-0000-0000-00000000000a'$$, 'rename own repo');
select pg_temp.expect_fail($$update public.repos set user_id = '00000000-0000-0000-0000-00000000000b' where id = '20000000-0000-0000-0000-00000000000a'$$, 'give repo away');
-- ✘ 不能自己把健檢標成「自動」（只有 worker 能排自動健檢）
select pg_temp.expect_fail($$insert into public.scans (repo_id, triggered_by) values ('20000000-0000-0000-0000-00000000000a', 'auto')$$, 'self-mark auto scan');
-- ✘ 不能呼叫 worker 專用的 claim
select pg_temp.expect_fail($$select * from public.claim_next_scan()$$, 'claim_next_scan');

-- 以使用者 B 的身分：看不到 A 的健檢
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
-- ✘ B 改不到 A 的 repo 的自動健檢（RLS 濾掉，0 列被改）
update public.repos set auto_scan = false where id = '20000000-0000-0000-0000-00000000000a';
reset role;
do $$ begin
  if not (select auto_scan from public.repos where id = '20000000-0000-0000-0000-00000000000a') then
    raise exception 'B must not be able to turn off A''s auto scan'; end if;
end $$;
set role authenticated;
do $$ begin
  if (select count(*) from public.scans) <> 0 then raise exception 'B must not see A''s scans'; end if;
end $$;

-- anon 什麼都看不到
set role anon;
select pg_temp.expect_fail($$select * from public.scans$$, 'anon read scans');

-- worker 搶任務：同一個只會被搶一次
reset role;
set role service_role;
do $$ begin
  if (select count(*) from public.claim_next_scan()) <> 1 then raise exception 'claim should return the queued scan'; end if;
  if (select count(*) from public.claim_next_scan()) <> 0 then raise exception 'second claim should be empty'; end if;
end $$;
reset role;

-- ── 002：叫醒 worker ──
-- 沒放 token：照樣能發起健檢，不送任何請求
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.scans (repo_id) values ('20000000-0000-0000-0000-00000000000a');
reset role;
do $$ begin
  if (select count(*) from net.calls) <> 0 then raise exception 'no token: must not call GitHub'; end if;
end $$;
-- 放了 token：發起健檢、新增安裝都會叫一次，而且 token 只出現在 header
insert into vault.decrypted_secrets values ('github_dispatch_token', 'tok_test');
set role authenticated;
insert into public.scans (repo_id) values ('20000000-0000-0000-0000-00000000000a');
insert into public.installations (github_installation_id) values (444);
reset role;
do $$ begin
  if (select count(*) from net.calls) <> 2 then raise exception 'expected 2 dispatch calls, got %', (select count(*) from net.calls); end if;
  if exists (select 1 from net.calls where url not like '%/actions/workflows/worker.yml/dispatches') then raise exception 'wrong url'; end if;
  if exists (select 1 from net.calls where body::text like '%tok_test%') then raise exception 'token leaked into body'; end if;
end $$;
-- 使用者不能自己呼叫叫醒函式
set role authenticated;
select pg_temp.expect_fail($$select public.kick_worker()$$, 'call kick_worker directly');
reset role;

-- ── 刪除我的所有資料：只刪自己的，健檢與結果一起刪，別人的不受影響 ──
set role service_role;
insert into public.findings (scan_id, user_id, category, severity, title, plain_explanation, advanced_explanation, fix_prompt, fingerprint)
  select id, user_id, 'secrets', 'critical', 't', 'p', 'a', 'f', 'fp' from public.scans
  where user_id = '00000000-0000-0000-0000-00000000000a' limit 1;
insert into public.scans (repo_id, user_id) values ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
delete from public.installations where user_id = '00000000-0000-0000-0000-00000000000a';
reset role;
do $$ begin
  if exists (select 1 from public.installations where user_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'A installations left'; end if;
  if exists (select 1 from public.repos where user_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'A repos left'; end if;
  if exists (select 1 from public.scans where user_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'A scans left'; end if;
  if exists (select 1 from public.findings where user_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'A findings left'; end if;
  if not exists (select 1 from public.scans where user_id = '00000000-0000-0000-0000-00000000000b') then raise exception 'B data must survive'; end if;
end $$;
-- B 不能刪 A 的（RLS 擋下：刪 0 筆，不報錯）
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
delete from public.installations where user_id = '00000000-0000-0000-0000-00000000000b';
reset role;
do $$ begin
  if not exists (select 1 from public.installations where user_id = '00000000-0000-0000-0000-00000000000b') then raise exception 'A deleted B''s data'; end if;
end $$;

-- ── 003：保存期限 ──
-- B 目前有一筆健檢；補兩筆 findings：一筆 100 天前、一筆今天
set role service_role;
insert into public.findings (scan_id, user_id, category, severity, title, plain_explanation, advanced_explanation, fix_prompt, fingerprint, created_at)
  select id, user_id, 'hygiene', 'low', 'old', 'p', 'a', 'f', 'fp-old', now() - interval '100 days' from public.scans where user_id = '00000000-0000-0000-0000-00000000000b' limit 1;
insert into public.findings (scan_id, user_id, category, severity, title, plain_explanation, advanced_explanation, fix_prompt, fingerprint)
  select id, user_id, 'hygiene', 'low', 'new', 'p', 'a', 'f', 'fp-new' from public.scans where user_id = '00000000-0000-0000-0000-00000000000b' limit 1;
do $$ begin
  if public.purge_expired_findings(90) <> 1 then raise exception 'should purge exactly the 100-day-old finding'; end if;
  if exists (select 1 from public.findings where title = 'old') then raise exception 'old finding still there'; end if;
  if not exists (select 1 from public.findings where title = 'new') then raise exception 'new finding must stay'; end if;
  if not exists (select 1 from public.scans where user_id = '00000000-0000-0000-0000-00000000000b') then raise exception 'scan (score) must stay'; end if;
end $$;
reset role;
-- 使用者不能自己清別人的、也不能呼叫清除函式
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select pg_temp.expect_fail($$select public.purge_expired_findings(0)$$, 'user calls purge');
-- ── 003：申請刪除帳號 ──
-- 只能申請自己的；申請時會叫醒 worker
reset role;
truncate net.calls;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
update public.profiles set delete_requested_at = now() where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.expect_fail($$update public.profiles set plan = 'pro'$$, 'still cannot change plan');
update public.profiles set delete_requested_at = now();
reset role;
do $$ begin
  if (select delete_requested_at from public.profiles where id = '00000000-0000-0000-0000-00000000000a') is not null then raise exception 'B requested deletion for A'; end if;
  if (select delete_requested_at from public.profiles where id = '00000000-0000-0000-0000-00000000000b') is null then raise exception 'B own request not saved'; end if;
  if (select count(*) from net.calls) <> 1 then raise exception 'delete request should kick worker once, got %', (select count(*) from net.calls); end if;
end $$;

-- ── 004：要求重新同步 repo 清單 ──
-- 只能要求自己的；要求時會叫醒 worker；不能藉機改狀態
reset role;
insert into public.installations (user_id, github_installation_id, status) values
  ('00000000-0000-0000-0000-00000000000a', 9001, 'active');
truncate net.calls;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
update public.installations set sync_requested_at = now() where github_installation_id = 9001;
select pg_temp.expect_fail($$update public.installations set status = 'active'$$, 'user sets installation status');
reset role;
do $$ begin
  if (select sync_requested_at from public.installations where github_installation_id = 9001) is not null then raise exception 'B requested sync on A installation'; end if;
  if (select count(*) from net.calls) <> 0 then raise exception 'foreign sync request must not kick worker'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update public.installations set sync_requested_at = now() where github_installation_id = 9001;
reset role;
do $$ begin
  if (select sync_requested_at from public.installations where github_installation_id = 9001) is null then raise exception 'A own sync request not saved'; end if;
  if (select count(*) from net.calls) <> 1 then raise exception 'sync request should kick worker once'; end if;
end $$;

-- ── 005：同步完成時間只有 worker 能寫 ──
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select pg_temp.expect_fail($$update public.installations set repos_synced_at = now() where github_installation_id = 9001$$, 'user sets repos_synced_at');
reset role;

-- ── 006：健檢徽章 ──
reset role;
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
set role service_role;
insert into public.installations (id, user_id, github_installation_id, status)
  values ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 333, 'active'),
         ('10000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000d', 444, 'active');
insert into public.repos (id, user_id, installation_id, github_repo_id, full_name)
  values ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000c', 3, 'c/app'),
         ('20000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-00000000000d', 4, 'd/secret');
insert into public.scans (repo_id, user_id, status, score, summary, finished_at) values
  ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'done', 41, '{"critical": 2}', now() - interval '2 days'),
  ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'done', 92, '{"critical": 0}', now() - interval '1 day'),
  ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'running', null, null, null);
reset role;
-- C 可以替自己的 repo 開徽章，不能替別人的
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
insert into public.badges (repo_id) values ('20000000-0000-0000-0000-00000000000c');
select pg_temp.expect_fail($$insert into public.badges (repo_id) values ('20000000-0000-0000-0000-00000000000d')$$, 'badge on someone else''s repo');
select pg_temp.expect_fail($$insert into public.badges (repo_id, user_id) values ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000d')$$, 'set badge user_id');
select pg_temp.expect_fail($$insert into public.badges (id, repo_id) values ('30000000-0000-0000-0000-0000000000ee', '20000000-0000-0000-0000-00000000000c')$$, 'choose badge id');
-- 之後的測試要用固定的 id（id 由資料庫隨機產生，使用者選不了）
reset role;
update public.badges set id = '30000000-0000-0000-0000-00000000000c' where repo_id = '20000000-0000-0000-0000-00000000000c';
set role authenticated;
-- D 看不到也刪不掉 C 的徽章
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
delete from public.badges;
do $$ begin
  if exists (select 1 from public.badges) then raise exception 'D can see C badge'; end if;
end $$;
-- 沒登入的人：只能透過 badge_status 拿到分數，讀不到資料表
set role anon;
select pg_temp.expect_fail($$select * from public.badges$$, 'anon read badges');
do $$
declare r record;
begin
  select * into r from public.badge_status('30000000-0000-0000-0000-00000000000c');
  if r.score <> 92 or r.has_critical then raise exception 'badge should show latest done scan (92, no critical), got % %', r.score, r.has_critical; end if;
  if exists (select 1 from public.badge_status('30000000-0000-0000-0000-0000000000ff')) then raise exception 'unknown badge returned data'; end if;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.badges where id = '30000000-0000-0000-0000-00000000000c') then raise exception 'D deleted C badge'; end if;
end $$;
-- 刪帳號（或刪 repo）徽章跟著消失
delete from auth.users where id = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  if exists (select 1 from public.badges where id = '30000000-0000-0000-0000-00000000000c') then raise exception 'badge survived account deletion'; end if;
end $$;

-- ── 007：免登入秒檢 ──
reset role;
truncate net.calls;
set role anon;
select pg_temp.expect_fail($$select * from public.quick_scans$$, 'anon read quick_scans');
select pg_temp.expect_fail($$insert into public.quick_scans (full_name) values ('a/b')$$, 'anon insert quick_scans directly');
select pg_temp.expect_fail($$select public.request_quick_scan('not a repo')$$, 'invalid repo name');
select pg_temp.expect_fail($$select public.request_quick_scan('a/b; drop table x')$$, 'injection-looking repo name');
select pg_temp.expect_fail($$select public.claim_next_quick_scan()$$, 'anon claims quick scan');
select pg_temp.expect_fail($$select public.purge_quick_scans(0)$$, 'anon purges quick scans');
do $$
declare a uuid; b uuid; c uuid; r record;
begin
  a := public.request_quick_scan(' Owner/Repo ');
  b := public.request_quick_scan('owner/repo');          -- 一小時內同一個 repo（不分大小寫）：同一筆
  if a <> b then raise exception 'same repo within 1h should reuse id'; end if;
  c := public.request_quick_scan('owner/other-repo.js');
  if c = a then raise exception 'different repo got same id'; end if;
  select * into r from public.quick_scan_status(a);
  if r.status <> 'queued' or r.full_name <> 'Owner/Repo' then raise exception 'status wrong: % %', r.status, r.full_name; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from net.calls) <> 2 then raise exception 'each new quick scan should kick worker once, got %', (select count(*) from net.calls); end if;
end $$;
-- 全站每天上限
insert into public.quick_scans (full_name) select 'bulk/r' || g from generate_series(1, 100) g;
set role anon;
select pg_temp.expect_fail($$select public.request_quick_scan('late/comer')$$, 'daily limit');
reset role;
-- worker 搶工作、7 天後清掉
set role service_role;
do $$ declare n int; begin
  select count(*) into n from public.claim_next_quick_scan();
  if n <> 1 then raise exception 'claim should return one row'; end if;
end $$;
update public.quick_scans set created_at = now() - interval '8 days' where full_name like 'bulk/%';
do $$ begin
  if public.purge_quick_scans(7) <> 100 then raise exception 'purge should remove the 100 old rows'; end if;
end $$;
reset role;

select 'ALL RLS TESTS PASSED';
