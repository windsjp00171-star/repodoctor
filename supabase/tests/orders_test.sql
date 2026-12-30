\set ON_ERROR_STOP on
set client_min_messages = warning;
create function pg_temp.expect_denied(q text, why text) returns void language plpgsql as $$
begin execute q; raise exception 'SHOULD HAVE FAILED: %', why;
exception when insufficient_privilege then null; end $$;
create function pg_temp.ok(c boolean, why text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAILED: %', why; end if; end $$;
insert into auth.users(id) values ('00000000-0000-0000-0000-0000000000e1'),('00000000-0000-0000-0000-0000000000e2');
set role service_role;
insert into public.installations(id,user_id,github_installation_id,status) values('10000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e1',901,'active');
insert into public.repos(id,user_id,installation_id,github_repo_id,full_name) values
 ('20000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-0000000000e1',91,'c/app'),
 ('20000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-0000000000e1',92,'c/other');
-- 1..8 同一個 repo，9 是另一個 repo
insert into public.scans(id,repo_id,user_id,status) select ('30000000-0000-0000-0000-0000000000e'||n)::uuid,
 (case when n=9 then '20000000-0000-0000-0000-0000000000e2' else '20000000-0000-0000-0000-0000000000e1' end)::uuid,'00000000-0000-0000-0000-0000000000e1','running' from generate_series(1,9) n;
create function pg_temp.c(n int, trial boolean default true) returns text language sql as $$ select public.claim_ai_credit(('30000000-0000-0000-0000-0000000000e'||n)::uuid, trial) $$;
create function pg_temp.r(n int) returns void language sql as $$ select public.release_ai_credit(('30000000-0000-0000-0000-0000000000e'||n)::uuid) $$;
create function pg_temp.done(n int) returns void language sql as $$ update public.scans set status='done' where id=('30000000-0000-0000-0000-0000000000e'||n)::uuid $$;
insert into public.orders(user_id,amount,is_test,trade_no) values
 ('00000000-0000-0000-0000-0000000000e1',100,true,'T1'),('00000000-0000-0000-0000-0000000000e2',100,true,'T2');
insert into public.orders(user_id,amount,is_test) values('00000000-0000-0000-0000-0000000000e1',100,true);
select pg_temp.ok(bool_and(trade_no ~ '^[A-Z0-9]{1,20}$'),'trade_no format') from public.orders;
select pg_temp.ok(pg_temp.c(1,false) is null,'free pool full: no trial, unpaid gives nothing');
select pg_temp.ok(pg_temp.c(1)='trial' and pg_temp.c(1)='trial','trial, idempotent');
select pg_temp.r(1);
select pg_temp.ok(pg_temp.c(1)='trial','failed trial is returned');
select pg_temp.done(1);
select pg_temp.ok(pg_temp.c(2) is null,'trial only once and without recheck');
select pg_temp.ok(public.mark_order_paid('T1',1,'E')='amount_mismatch','amount');
select pg_temp.ok(public.mark_order_paid('NO',100,'E')='unknown','unknown');
select pg_temp.ok(public.mark_order_paid('T2',100,'E')='paid','other user pays');
select pg_temp.ok(pg_temp.c(2) is null,'other user credit not usable');
select pg_temp.ok(public.mark_order_paid('T1',100,'E')='paid','paid');
select pg_temp.ok(public.mark_order_paid('T1',100,'E')='already','resend');
select pg_temp.ok(pg_temp.c(2,false)='paid' and pg_temp.c(2,false)='paid','paid works when free pool full, idempotent');
select pg_temp.ok(pg_temp.c(3) is null,'no recheck while first scan still running');
select pg_temp.r(2);
select pg_temp.ok(pg_temp.c(3)='paid','failed paid scan is returned');
select pg_temp.done(3);
select pg_temp.ok(pg_temp.c(9) is null,'recheck is same repo only');
select pg_temp.ok(pg_temp.c(4,false)='recheck' and pg_temp.c(4)='recheck','recheck, idempotent');
select pg_temp.r(4);
update public.orders set used_at=now()-interval '8 days' where trade_no='T1';
select pg_temp.ok(pg_temp.c(5) is null,'recheck expires after 7 days');
update public.orders set used_at=now()-interval '6 days' where trade_no='T1';
select pg_temp.ok(pg_temp.c(5)='recheck','failed recheck is returned');
select pg_temp.done(5);
select pg_temp.ok(pg_temp.c(6) is null,'only one recheck');
delete from public.scans where repo_id='20000000-0000-0000-0000-0000000000e1' and id<>'30000000-0000-0000-0000-0000000000e8';
select pg_temp.ok(pg_temp.c(8) is null,'deleting scans revives nothing');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false);
select pg_temp.ok((select count(*) from public.orders)=2,'sees only own');
select pg_temp.expect_denied($$insert into public.orders(amount,is_test) values(1,false)$$,'insert');
select pg_temp.expect_denied($$update public.orders set status='paid'$$,'update');
select pg_temp.expect_denied($$delete from public.orders$$,'delete');
select pg_temp.expect_denied($$update public.profiles set ai_trial_used_at=null$$,'reset own trial');
select pg_temp.expect_denied($$select public.mark_order_paid('T1',100,'E')$$,'mark');
select pg_temp.expect_denied($$select public.claim_ai_credit('30000000-0000-0000-0000-0000000000e8',true)$$,'claim');
select pg_temp.expect_denied($$select public.release_ai_credit('30000000-0000-0000-0000-0000000000e3')$$,'release');
select pg_temp.expect_denied($$insert into public.ai_spend(free,twd) values(true,0)$$,'write spend');
select pg_temp.expect_denied($$delete from public.ai_spend$$,'delete spend');
reset role; set role anon;
select pg_temp.expect_denied($$select * from public.orders$$,'anon');
select pg_temp.expect_denied($$select * from public.ai_spend$$,'anon spend');
reset role; set role service_role;
insert into public.ai_spend(free,twd) values(true,20);
update public.ai_spend set twd=3.5;
select pg_temp.ok((select sum(twd) from public.ai_spend where free)=3.5,'worker records spend');
reset role; set role authenticated;
select pg_temp.ok((select count(*) from public.ai_spend)=0,'non-admin sees no spend');
reset role;
insert into public.app_admins(user_id) values('00000000-0000-0000-0000-0000000000e1');
set role authenticated;
select pg_temp.ok((select count(*) from public.ai_spend)=1,'admin reads spend');
select pg_temp.expect_denied($$insert into public.ai_spend(free,twd) values(true,0)$$,'admin writes spend');
select pg_temp.expect_denied($$update public.ai_spend set twd=0$$,'admin edits spend');
select pg_temp.expect_denied($$delete from public.ai_spend$$,'admin deletes spend');
reset role;
delete from auth.users where id='00000000-0000-0000-0000-0000000000e1';
select pg_temp.ok((select count(*) from public.orders where user_id is null)=2,'orders kept after account deletion');
select 'orders tests passed';
