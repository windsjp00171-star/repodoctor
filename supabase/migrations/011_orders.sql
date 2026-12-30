-- 單次 AI 健檢的付款（綠界）。一筆付款成功的訂單＝一次 AI 健檢＋同一個 repo 7 天內複檢一次。
-- 每個帳號另有一次免費 AI 健檢（記在 profiles，不含複檢）。
-- 使用者只能看自己的訂單；建立、開通、使用都由後端（Edge Function、worker）用 service role 做。
-- 回復（會刪掉付款紀錄，先匯出）：
--   drop function public.mark_order_paid(text, int, text);
--   drop function public.claim_ai_credit(uuid, boolean);
--   drop function public.release_ai_credit(uuid);
--   drop table public.orders;
--   alter table public.profiles drop column ai_trial_used_at, drop column ai_trial_scan_id;
create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users (id) on delete set null,  -- 刪帳號後留交易紀錄對帳，但不再連到人
  -- 綠界的訂單編號：英數字、最多 20 字、不能重複
  trade_no         text not null unique default 'RD' || upper(left(replace(gen_random_uuid()::text, '-', ''), 18)),
  amount           int  not null check (amount > 0),                    -- 新台幣，由後端決定
  status           text not null default 'pending' check (status in ('pending', 'paid', 'refunded')),
  is_test          boolean not null,                                    -- 綠界測試環境的訂單，不是真的收到錢
  ecpay_trade_no   text,
  created_at       timestamptz not null default now(),
  paid_at          timestamptz,
  used_at          timestamptz,                                         -- 有值＝額度用掉了（健檢紀錄被刪也不會復活）
  used_scan_id     uuid unique references public.scans (id) on delete set null,
  used_repo        bigint,                                              -- GitHub 的 repo 編號：複檢只限同一個 repo
  recheck_used_at  timestamptz,
  recheck_scan_id  uuid unique references public.scans (id) on delete set null
);
-- 首次免費的 AI 健檢用掉了沒（使用者改不到：profiles 只開放改 report_mode 和 delete_requested_at）
alter table public.profiles
  add column ai_trial_used_at timestamptz,
  add column ai_trial_scan_id uuid references public.scans (id) on delete set null;

create index orders_user_idx on public.orders (user_id, created_at desc);

alter table public.orders enable row level security;
create policy "own orders" on public.orders for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant all on public.orders to service_role;

-- 綠界通知付款成功時呼叫。綠界會重送通知，同一筆只會開通一次；金額不符不開通。
create function public.mark_order_paid(p_trade_no text, p_amount int, p_ecpay_trade_no text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  select * into o from public.orders where trade_no = p_trade_no for update;
  if not found then return 'unknown'; end if;
  if o.amount is distinct from p_amount then return 'amount_mismatch'; end if;
  if o.status <> 'pending' then return 'already'; end if;
  update public.orders set status = 'paid', paid_at = now(), ecpay_trade_no = p_ecpay_trade_no where id = o.id;
  return 'paid';
end $$;

-- worker 開始 AI 健檢前呼叫。依序使用：免費複檢 → 首次免費 → 已付款的額度。
-- 回傳用了哪一種（recheck / trial / paid），沒有可用的回傳 null。同一次健檢重複呼叫只扣一次。
-- p_allow_trial：全站免費名額滿了就傳 false，付費的不受影響。
create function public.claim_ai_credit(p_scan_id uuid, p_allow_trial boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_repo bigint;
begin
  select s.user_id, r.github_repo_id into v_user, v_repo
    from public.scans s join public.repos r on r.id = s.repo_id where s.id = p_scan_id;
  if not found then return null; end if;

  if exists (select 1 from public.orders where recheck_scan_id = p_scan_id) then return 'recheck'; end if;
  if exists (select 1 from public.profiles where ai_trial_scan_id = p_scan_id) then return 'trial'; end if;
  if exists (select 1 from public.orders where used_scan_id = p_scan_id) then return 'paid'; end if;

  -- 複檢：同一個 repo、第一次健檢後 7 天內、第一次已經跑完
  update public.orders set recheck_used_at = now(), recheck_scan_id = p_scan_id
  where id = (
    select o.id from public.orders o
    where o.user_id = v_user and o.status = 'paid' and o.used_repo = v_repo
      and o.used_at > now() - interval '7 days' and o.recheck_used_at is null
      and not exists (select 1 from public.scans s where s.id = o.used_scan_id and s.status <> 'done')
    order by o.used_at for update of o skip locked limit 1
  );
  if found then return 'recheck'; end if;

  if p_allow_trial then
    update public.profiles set ai_trial_used_at = now(), ai_trial_scan_id = p_scan_id
    where id = v_user and ai_trial_used_at is null;
    if found then return 'trial'; end if;
  end if;

  update public.orders set used_at = now(), used_scan_id = p_scan_id, used_repo = v_repo
  where id = (
    select o.id from public.orders o
    where o.user_id = v_user and o.status = 'paid' and o.used_at is null
    order by o.paid_at for update of o skip locked limit 1
  );
  if found then return 'paid'; end if;
  return null;
end $$;

-- 健檢失敗：用掉的是哪一種就還哪一種
create function public.release_ai_credit(p_scan_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.orders set recheck_used_at = null, recheck_scan_id = null where recheck_scan_id = p_scan_id;
  update public.orders set used_at = null, used_scan_id = null, used_repo = null where used_scan_id = p_scan_id;
  update public.profiles set ai_trial_used_at = null, ai_trial_scan_id = null where ai_trial_scan_id = p_scan_id;
$$;

revoke all on function public.mark_order_paid(text, int, text) from public, anon, authenticated;
revoke all on function public.claim_ai_credit(uuid, boolean) from public, anon, authenticated;
revoke all on function public.release_ai_credit(uuid) from public, anon, authenticated;
grant execute on function public.mark_order_paid(text, int, text) to service_role;
grant execute on function public.claim_ai_credit(uuid, boolean) to service_role;
grant execute on function public.release_ai_credit(uuid) to service_role;

notify pgrst, 'reload schema';
