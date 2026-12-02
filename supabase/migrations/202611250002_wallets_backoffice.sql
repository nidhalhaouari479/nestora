-- Backoffice « Wallet » : consultation des portefeuilles, des mouvements et des parrainages.
-- À appliquer après 202611250001_wallet_referrals.sql.
--
-- Lecture seule. Nouvelle permission wallets.view (super_admin ; recopiée aux autres rôles par le
-- trigger de synchronisation). Toutes les données passent par les fonctions staff_* ci-dessous.

insert into public.staff_role_permissions (role, permission) values ('super_admin', 'wallets.view')
on conflict do nothing;

-- The team (students.view or wallets.view) reads every wallet.
drop policy if exists "Users read own wallet" on public.wallets;
create policy "Users read own wallet" on public.wallets
for select to authenticated using (
  auth.uid() = user_id or public.staff_has_permission('students.view') or public.staff_has_permission('wallets.view'));

drop policy if exists "Users read own wallet transactions" on public.wallet_transactions;
create policy "Users read own wallet transactions" on public.wallet_transactions
for select to authenticated using (
  auth.uid() = user_id or public.staff_has_permission('students.view') or public.staff_has_permission('wallets.view'));

drop policy if exists "Users read own referrals" on public.referrals;
create policy "Users read own referrals" on public.referrals
for select to authenticated using (
  auth.uid() in (owner_id, used_by) or public.staff_has_permission('students.view') or public.staff_has_permission('wallets.view'));

-- ---------------------------------------------------------------------------
-- 1. Blocs réutilisés (internes, non exposés)
-- ---------------------------------------------------------------------------

-- Who owns a wallet: student, landlord (client portal) or team member.
create or replace function public.wallet_account(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'user_id', p_user,
    'type', case when s.user_id is not null then 'staff' when l.id is not null then 'landlord' else 'student' end,
    'name', coalesce(s.full_name, l.full_name, nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), '')),
    'email', u.email,
    'phone', case when p.phone_number is not null then trim(coalesce(p.phone_country_code, '') || ' ' || p.phone_number) end,
    'profile_id', p.id,
    'landlord_id', l.id)
  from auth.users u
  left join public.student_profiles p on p.user_id = u.id
  left join public.staff_members s on s.user_id = u.id
  left join lateral (select x.id, x.full_name from public.landlords x where x.user_id = u.id limit 1) l on true
  where u.id = p_user;
$$;

-- A referral with both accounts, the rental case, the listing and the booking payment that triggers the reward.
create or replace function public.wallet_referral_json(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id, 'code', r.code, 'status', r.status,
    'created_at', r.created_at, 'rewarded_at', r.rewarded_at, 'cancelled_at', r.cancelled_at,
    'owner_reward_tnd', r.owner_reward_tnd, 'user_reward_tnd', r.user_reward_tnd,
    'owner', public.wallet_account(r.owner_id),
    'used_by', public.wallet_account(r.used_by),
    'case', (select jsonb_build_object('id', c.id, 'reference', c.reference, 'status', c.status, 'listing_id', c.listing_id, 'listing_title', l.title)
             from public.rental_cases c left join public.listings l on l.id = c.listing_id where c.id = r.rental_case_id),
    'payment', (select jsonb_build_object('id', p.id, 'reference', p.reference, 'review_status', p.review_status, 'amount_tnd', p.amount_tnd,
                  'verified_amount_tnd', p.verified_amount_tnd, 'reconciled_at', p.reconciled_at, 'verifier_name', p.verifier_name,
                  'bank_reference', p.bank_reference, 'submitted_at', p.submitted_at)
                from public.payments p where p.rental_case_id = r.rental_case_id and p.kind = 'initial'
                order by p.submitted_at desc limit 1))
  from public.referrals r where r.id = p_id;
$$;

create or replace function public.wallet_transaction_json(p_id uuid, p_full boolean default false)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', t.id, 'created_at', t.created_at, 'kind', t.kind, 'label', t.label,
    'amount_tnd', t.amount_tnd, 'balance_before_tnd', t.balance_after_tnd - t.amount_tnd, 'balance_after_tnd', t.balance_after_tnd,
    'wallet_code', w.referral_code,
    'account', public.wallet_account(t.user_id),
    'referral_id', t.referral_id,
    'referral', case when t.referral_id is null then null
                     when p_full then public.wallet_referral_json(t.referral_id)
                     else (select jsonb_build_object('code', r.code, 'status', r.status,
                             'case_reference', (select c.reference from public.rental_cases c where c.id = r.rental_case_id))
                           from public.referrals r where r.id = t.referral_id) end)
  from public.wallet_transactions t
  join public.wallets w on w.user_id = t.user_id
  where t.id = p_id;
$$;

revoke execute on function public.wallet_account(uuid) from public, anon, authenticated;
revoke execute on function public.wallet_referral_json(uuid) from public, anon, authenticated;
revoke execute on function public.wallet_transaction_json(uuid, boolean) from public, anon, authenticated;

create or replace function public.staff_wallets_guard()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.staff_has_permission('wallets.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.staff_wallets_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Vue d'ensemble + liste des portefeuilles
-- ---------------------------------------------------------------------------
create or replace function public.staff_wallets(p_search text default '', p_type text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_term text := nullif(trim(coalesce(p_search, '')), '');
begin
  perform public.staff_wallets_guard();
  return jsonb_build_object(
    'summary', (select jsonb_build_object(
      'wallets', (select count(*) from public.wallets),
      'total_balance_tnd', (select coalesce(sum(balance_tnd), 0) from public.wallets),
      'with_balance', (select count(*) from public.wallets where balance_tnd > 0),
      'start_total_tnd', (select coalesce(sum(amount_tnd), 0) from public.wallet_transactions where kind = 'start_bonus'),
      'referral_total_tnd', (select coalesce(sum(amount_tnd), 0) from public.wallet_transactions where kind in ('referral_owner', 'referral_user')),
      'month_total_tnd', (select coalesce(sum(amount_tnd), 0) from public.wallet_transactions
                           where created_at >= date_trunc('month', now() at time zone 'Africa/Tunis') at time zone 'Africa/Tunis'),
      'transactions', (select count(*) from public.wallet_transactions),
      'referrals_rewarded', (select count(*) from public.referrals where status = 'rewarded'),
      'referrals_pending', (select count(*) from public.referrals where status = 'pending'),
      'referrals_cancelled', (select count(*) from public.referrals where status = 'cancelled'))),
    'wallets', coalesce((
      select jsonb_agg(x.item order by (x.item ->> 'balance_tnd')::numeric desc, x.item ->> 'created_at' desc)
      from (
        select jsonb_build_object(
          'user_id', w.user_id, 'referral_code', w.referral_code, 'balance_tnd', w.balance_tnd,
          'start_amount_tnd', w.start_amount_tnd, 'created_at', w.created_at, 'account', a.account,
          'total_credited_tnd', (select coalesce(sum(t.amount_tnd), 0) from public.wallet_transactions t where t.user_id = w.user_id and t.amount_tnd > 0),
          'transactions', (select count(*) from public.wallet_transactions t where t.user_id = w.user_id),
          'last_movement_at', (select max(t.created_at) from public.wallet_transactions t where t.user_id = w.user_id),
          'referrals_rewarded', (select count(*) from public.referrals r where r.owner_id = w.user_id and r.status = 'rewarded'),
          'referrals_pending', (select count(*) from public.referrals r where r.owner_id = w.user_id and r.status = 'pending'),
          'used_code', (select r.code from public.referrals r where r.used_by = w.user_id and r.status <> 'cancelled' limit 1)) as item
        from public.wallets w
        cross join lateral (select public.wallet_account(w.user_id) as account) a
        where (coalesce(p_type, '') = '' or a.account ->> 'type' = p_type)
          and (v_term is null
               or w.referral_code ilike '%' || v_term || '%'
               or coalesce(a.account ->> 'name', '') ilike '%' || v_term || '%'
               or coalesce(a.account ->> 'email', '') ilike '%' || v_term || '%'
               or coalesce(a.account ->> 'phone', '') ilike '%' || v_term || '%')
      ) x), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Tous les mouvements
-- ---------------------------------------------------------------------------
create or replace function public.staff_wallet_transactions(
  p_search text default '', p_kind text default '', p_from date default null, p_to date default null, p_limit integer default 500)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_term text := nullif(trim(coalesce(p_search, '')), '');
begin
  perform public.staff_wallets_guard();
  return coalesce((
    select jsonb_agg(public.wallet_transaction_json(t.id) order by t.created_at desc)
    from (
      select t.id, t.created_at
      from public.wallet_transactions t
      join public.wallets w on w.user_id = t.user_id
      cross join lateral (select public.wallet_account(t.user_id) as account) a
      where (coalesce(p_kind, '') = '' or t.kind = p_kind)
        and (p_from is null or t.created_at >= p_from::timestamp at time zone 'Africa/Tunis')
        and (p_to is null or t.created_at < (p_to + 1)::timestamp at time zone 'Africa/Tunis')
        and (v_term is null
             or w.referral_code ilike '%' || v_term || '%'
             or t.label ilike '%' || v_term || '%'
             or coalesce(a.account ->> 'name', '') ilike '%' || v_term || '%'
             or coalesce(a.account ->> 'email', '') ilike '%' || v_term || '%')
      order by t.created_at desc
      limit least(greatest(coalesce(p_limit, 500), 1), 2000)
    ) t), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Tous les parrainages
-- ---------------------------------------------------------------------------
create or replace function public.staff_referrals(p_search text default '', p_status text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_term text := nullif(trim(coalesce(p_search, '')), '');
begin
  perform public.staff_wallets_guard();
  return coalesce((
    select jsonb_agg(x.item order by x.created_at desc)
    from (
      select public.wallet_referral_json(r.id) as item, r.created_at
      from public.referrals r
      where coalesce(p_status, '') = '' or r.status = p_status
    ) x
    where v_term is null
       or x.item ->> 'code' ilike '%' || v_term || '%'
       or coalesce(x.item #>> '{owner,name}', '') ilike '%' || v_term || '%'
       or coalesce(x.item #>> '{owner,email}', '') ilike '%' || v_term || '%'
       or coalesce(x.item #>> '{used_by,name}', '') ilike '%' || v_term || '%'
       or coalesce(x.item #>> '{used_by,email}', '') ilike '%' || v_term || '%'
       or coalesce(x.item #>> '{case,reference}', '') ilike '%' || v_term || '%'), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Détail d'un portefeuille / d'un mouvement
-- ---------------------------------------------------------------------------
create or replace function public.staff_wallet_detail(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.staff_wallets_guard();
  if not exists (select 1 from public.wallets where user_id = p_user) then
    return null;
  end if;
  return (
    select jsonb_build_object(
      'user_id', w.user_id, 'referral_code', w.referral_code, 'balance_tnd', w.balance_tnd,
      'start_amount_tnd', w.start_amount_tnd, 'created_at', w.created_at, 'updated_at', w.updated_at,
      'account', public.wallet_account(w.user_id),
      'total_credited_tnd', (select coalesce(sum(t.amount_tnd), 0) from public.wallet_transactions t where t.user_id = w.user_id and t.amount_tnd > 0),
      'total_debited_tnd', (select coalesce(-sum(t.amount_tnd), 0) from public.wallet_transactions t where t.user_id = w.user_id and t.amount_tnd < 0),
      'transactions', coalesce((select jsonb_agg(public.wallet_transaction_json(t.id) order by t.created_at desc)
                                from public.wallet_transactions t where t.user_id = w.user_id), '[]'::jsonb),
      'referrals', coalesce((select jsonb_agg(public.wallet_referral_json(r.id) order by r.created_at desc)
                             from public.referrals r where r.owner_id = w.user_id or r.used_by = w.user_id), '[]'::jsonb))
    from public.wallets w where w.user_id = p_user);
end;
$$;

create or replace function public.staff_wallet_transaction(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.staff_wallets_guard();
  return public.wallet_transaction_json(p_id, true);
end;
$$;

revoke execute on function public.staff_wallets(text, text) from public, anon;
revoke execute on function public.staff_wallet_transactions(text, text, date, date, integer) from public, anon;
revoke execute on function public.staff_referrals(text, text) from public, anon;
revoke execute on function public.staff_wallet_detail(uuid) from public, anon;
revoke execute on function public.staff_wallet_transaction(uuid) from public, anon;

grant execute on function public.staff_wallets(text, text) to authenticated;
grant execute on function public.staff_wallet_transactions(text, text, date, date, integer) to authenticated;
grant execute on function public.staff_referrals(text, text) to authenticated;
grant execute on function public.staff_wallet_detail(uuid) to authenticated;
grant execute on function public.staff_wallet_transaction(uuid) to authenticated;

notify pgrst, 'reload schema';
