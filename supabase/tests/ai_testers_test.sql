\set ON_ERROR_STOP on
set client_min_messages = warning;
create function pg_temp.expect_fail(sql text, why text) returns void language plpgsql as $$
begin execute sql; raise exception 'SHOULD HAVE FAILED: %', why;
exception when others then if sqlerrm like 'SHOULD HAVE FAILED%' then raise; end if; end $$;
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000c1'), ('00000000-0000-0000-0000-0000000000c2');
insert into public.app_admins (user_id) values ('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
insert into public.ai_testers (github_login) values ('friend-a'), ('friend-b');
delete from public.ai_testers where github_login = 'friend-b';
do $$ begin if not public.is_admin() or (select count(*) from public.ai_testers) <> 1 then raise exception 'admin'; end if; end $$;
select pg_temp.expect_fail($$insert into public.ai_testers (github_login) values ('*')$$, 'star');
select pg_temp.expect_fail($$insert into public.ai_testers (github_login) values ('Friend-A')$$, 'upper case');
select pg_temp.expect_fail($$select * from public.app_admins$$, 'admin reads admins');
select pg_temp.expect_fail($$insert into public.app_admins values ('00000000-0000-0000-0000-0000000000c2')$$, 'admin adds admin');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
do $$ begin if public.is_admin() or (select count(*) from public.ai_testers) <> 0 then raise exception 'non-admin sees list'; end if; end $$;
select pg_temp.expect_fail($$insert into public.ai_testers (github_login) values ('me')$$, 'self invite');
select pg_temp.expect_fail($$insert into public.app_admins values ('00000000-0000-0000-0000-0000000000c2')$$, 'self admin');
delete from public.ai_testers;
reset role; set role anon;
select pg_temp.expect_fail($$select * from public.ai_testers$$, 'anon');
select pg_temp.expect_fail($$select public.is_admin()$$, 'anon fn');
reset role;
do $$ begin if (select count(*) from public.ai_testers) <> 1 then raise exception 'non-admin deleted'; end if; end $$;
select 'ai_testers tests passed';
