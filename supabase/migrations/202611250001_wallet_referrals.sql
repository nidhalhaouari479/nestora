-- Nestora · Portefeuille + code de parrainage.
-- À appliquer après 202611240003_holds_admin.sql.
--
-- Portefeuille :
--   • chaque compte (ancien ou nouveau) a un portefeuille, créé automatiquement ;
--   • à la création, il reçoit une seule fois le montant de départ start_wallet (Réglages, 5 TND
--     par défaut, 0 possible). Modifier start_wallet ne change pas les portefeuilles déjà créés ;
--   • le solde ne bouge que par les fonctions de la base ; chaque mouvement est historisé.
-- Code de parrainage :
--   • chaque compte a un code unique de 6 caractères (A–Z, 2–9, sans I/O/0/1 pour éviter les
--     confusions), généré automatiquement et impossible à modifier ;
--   • un étudiant qui loue un logement (Instant Booking) peut saisir le code d'un autre compte ;
--   • quand le paiement de réservation est confirmé par l'équipe, le propriétaire du code reçoit
--     referral_owner_reward et l'étudiant qui l'a utilisé reçoit referral_user_reward (Réglages) ;
--   • un étudiant ne peut utiliser qu'un seul code (son propre code est refusé). Si son dossier
--     est annulé avant la confirmation, le code est libéré et pourra servir à une prochaine location.

-- ---------------------------------------------------------------------------
-- 1. Réglages (montants en TND)
-- ---------------------------------------------------------------------------
alter table public.app_settings
  add column if not exists start_wallet numeric(12,2) not null default 5 check (start_wallet between 0 and 10000),
  add column if not exists referral_owner_reward numeric(12,2) not null default 5 check (referral_owner_reward between 0 and 10000),
  add column if not exists referral_user_reward numeric(12,2) not null default 5 check (referral_user_reward between 0 and 10000);

create or replace function public.public_app_settings()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'company_bank_name', s.company_bank_name, 'company_rib', s.company_rib, 'visit_fee_tnd', s.visit_fee_tnd,
    'start_wallet', s.start_wallet, 'referral_owner_reward', s.referral_owner_reward, 'referral_user_reward', s.referral_user_reward)
  from public.app_settings s where s.id;
$$;

revoke execute on function public.public_app_settings() from public;
grant execute on function public.public_app_settings() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Schéma
-- ---------------------------------------------------------------------------
create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  referral_code text not null unique check (referral_code ~ '^[A-Z0-9]{6}$'),
  balance_tnd numeric(12,2) not null default 0 check (balance_tnd >= 0),
  start_amount_tnd numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  used_by uuid not null references auth.users(id) on delete cascade,
  rental_case_id uuid references public.rental_cases(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'rewarded', 'cancelled')),
  owner_reward_tnd numeric(12,2) not null default 0 check (owner_reward_tnd >= 0),
  user_reward_tnd numeric(12,2) not null default 0 check (user_reward_tnd >= 0),
  created_at timestamptz not null default now(),
  rewarded_at timestamptz,
  cancelled_at timestamptz,
  constraint referrals_not_self check (owner_id <> used_by)
);

-- One code per student (a cancelled rental frees it), one code per rental case.
create unique index if not exists referrals_one_per_user on public.referrals (used_by) where status <> 'cancelled';
create unique index if not exists referrals_one_per_case on public.referrals (rental_case_id) where status <> 'cancelled';
create index if not exists referrals_owner_idx on public.referrals (owner_id, created_at desc);

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wallets(user_id) on delete cascade,
  kind text not null check (kind in ('start_bonus', 'referral_owner', 'referral_user')),
  amount_tnd numeric(12,2) not null check (amount_tnd <> 0),
  balance_after_tnd numeric(12,2) not null,
  label text not null check (length(label) <= 200),
  referral_id uuid references public.referrals(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists wallet_transactions_start_once on public.wallet_transactions (user_id) where kind = 'start_bonus';
create index if not exists wallet_transactions_user_idx on public.wallet_transactions (user_id, created_at desc);

-- The code is fixed for the life of the account.
create or replace function public.wallets_guard_code()
returns trigger
language plpgsql
as $$
begin
  if new.referral_code is distinct from old.referral_code then
    raise exception 'Le code de parrainage ne peut pas être modifié.' using errcode = 'check_violation';
  end if;
  if new.start_amount_tnd is distinct from old.start_amount_tnd then
    raise exception 'Le montant de départ ne peut pas être modifié.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists wallets_guard_code on public.wallets;
create trigger wallets_guard_code
before update on public.wallets
for each row execute function public.wallets_guard_code();

-- ---------------------------------------------------------------------------
-- 3. Droits de lecture : chaque compte voit son portefeuille ; l'équipe voit tout
-- ---------------------------------------------------------------------------
alter table public.wallets enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.referrals enable row level security;

drop policy if exists "Users read own wallet" on public.wallets;
create policy "Users read own wallet" on public.wallets
for select to authenticated using (auth.uid() = user_id or public.staff_has_permission('students.view'));

drop policy if exists "Users read own wallet transactions" on public.wallet_transactions;
create policy "Users read own wallet transactions" on public.wallet_transactions
for select to authenticated using (auth.uid() = user_id or public.staff_has_permission('students.view'));

drop policy if exists "Users read own referrals" on public.referrals;
create policy "Users read own referrals" on public.referrals
for select to authenticated using (auth.uid() in (owner_id, used_by) or public.staff_has_permission('students.view'));

-- ---------------------------------------------------------------------------
-- 4. Création du portefeuille (+ montant de départ, une seule fois)
-- ---------------------------------------------------------------------------
create or replace function public.generate_referral_code()
returns text
language plpgsql
volatile
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text := '';
begin
  for i in 1..6 loop
    v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
  end loop;
  return v_code;
end;
$$;

create or replace function public.ensure_wallet(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start numeric(12,2);
  v_rows integer := 0;
begin
  if p_user is null or exists (select 1 from public.wallets where user_id = p_user) then
    return;
  end if;
  v_start := coalesce((select start_wallet from public.app_settings where id), 0);

  -- Retry on the (rare) collision of a random code.
  for attempt in 1..20 loop
    begin
      insert into public.wallets (user_id, referral_code, balance_tnd, start_amount_tnd)
      values (p_user, public.generate_referral_code(), v_start, v_start)
      on conflict (user_id) do nothing;
      get diagnostics v_rows = row_count;
      exit;
    exception when unique_violation then
      if attempt = 20 then
        raise;
      end if;
    end;
  end loop;

  if v_rows = 1 and v_start > 0 then
    insert into public.wallet_transactions (user_id, kind, amount_tnd, balance_after_tnd, label)
    values (p_user, 'start_bonus', v_start, v_start, 'Bonus de bienvenue');
  end if;
end;
$$;

create or replace function public.wallet_credit(p_user uuid, p_kind text, p_amount numeric, p_label text, p_referral uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance numeric(12,2);
begin
  if p_user is null or p_amount is null or p_amount <= 0 then
    return;
  end if;
  perform public.ensure_wallet(p_user);
  update public.wallets set balance_tnd = balance_tnd + p_amount, updated_at = now()
  where user_id = p_user
  returning balance_tnd into v_balance;
  insert into public.wallet_transactions (user_id, kind, amount_tnd, balance_after_tnd, label, referral_id)
  values (p_user, p_kind, p_amount, v_balance, left(p_label, 200), p_referral);
end;
$$;

revoke execute on function public.generate_referral_code() from public, anon, authenticated;
revoke execute on function public.ensure_wallet(uuid) from public, anon, authenticated;
revoke execute on function public.wallet_credit(uuid, text, numeric, text, uuid) from public, anon, authenticated;

-- New accounts.
create or replace function public.create_wallet_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ensure_wallet(new.id);
  return new;
end;
$$;

drop trigger if exists create_wallet_after_auth_signup on auth.users;
create trigger create_wallet_after_auth_signup
after insert on auth.users
for each row execute function public.create_wallet_for_auth_user();

-- Existing accounts: same rule, the start amount is credited once.
do $$
declare
  v_user uuid;
begin
  for v_user in select id from auth.users order by created_at loop
    perform public.ensure_wallet(v_user);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Parrainage
-- ---------------------------------------------------------------------------
alter type public.notification_type add value if not exists 'wallet_credit';

-- 5 → "5", 2.50 → "2.5".
create or replace function public.fmt_tnd(p_amount numeric)
returns text language sql immutable as $$
  select rtrim(rtrim(to_char(coalesce(p_amount, 0), 'FM9999999990.00'), '0'), '.');
$$;

-- Why a code cannot be used by this student (null = it can).
create or replace function public.referral_code_problem(p_user uuid, p_code text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_user is null then 'not_authenticated'
    when (select w.user_id from public.wallets w where w.referral_code = p_code) is null then 'unknown'
    when (select w.user_id from public.wallets w where w.referral_code = p_code) = p_user then 'own_code'
    when exists (select 1 from public.referrals r where r.used_by = p_user and r.status <> 'cancelled') then 'already_used'
  end;
$$;

revoke execute on function public.referral_code_problem(uuid, text) from public, anon, authenticated;

-- Checked by the app before sending an Instant Booking.
create or replace function public.student_check_referral_code(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_problem text;
begin
  if v_code !~ '^[A-Z0-9]{6}$' then
    return jsonb_build_object('valid', false, 'reason', 'format');
  end if;
  v_problem := public.referral_code_problem(auth.uid(), v_code);
  return jsonb_build_object('valid', v_problem is null, 'reason', v_problem, 'code', v_code);
end;
$$;

-- Credits both accounts once the initial booking payment of the case is confirmed by the team.
create or replace function public.referral_settle(p_case uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref public.referrals;
  v_title text;
begin
  if p_case is null or not exists (
    select 1 from public.payments p where p.rental_case_id = p_case and p.kind = 'initial' and p.review_status = 'verified'
  ) then
    return;
  end if;

  -- Atomic: a second call finds nothing pending.
  update public.referrals set status = 'rewarded', rewarded_at = now()
  where rental_case_id = p_case and status = 'pending'
  returning * into v_ref;
  if v_ref.id is null then
    return;
  end if;

  v_title := public.listing_title((select listing_id from public.rental_cases where id = p_case));

  perform public.wallet_credit(v_ref.owner_id, 'referral_owner', v_ref.owner_reward_tnd,
    'Parrainage · un étudiant a loué avec ton code', v_ref.id);
  perform public.wallet_credit(v_ref.used_by, 'referral_user', v_ref.user_reward_tnd,
    'Code de parrainage ' || v_ref.code || ' · ' || v_title, v_ref.id);

  if v_ref.owner_reward_tnd > 0 then
    perform public.notify(v_ref.owner_id, 'wallet_credit', 'Parrainage récompensé',
      '+' || public.fmt_tnd(v_ref.owner_reward_tnd) || ' TND · un étudiant a loué avec ton code ' || v_ref.code,
      '/portefeuille', v_ref.id);
  end if;
  if v_ref.user_reward_tnd > 0 then
    perform public.notify(v_ref.used_by, 'wallet_credit', 'Bonus de parrainage',
      '+' || public.fmt_tnd(v_ref.user_reward_tnd) || ' TND · code ' || v_ref.code || ' utilisé pour ' || v_title,
      '/portefeuille', v_ref.id);
  end if;
end;
$$;

revoke execute on function public.referral_settle(uuid) from public, anon, authenticated;

-- The student attaches a code to their rental case (right after the Instant Booking).
create or replace function public.student_apply_referral_code(p_case uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_problem text;
  v_owner uuid;
  v_settings public.app_settings;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.rental_cases c where c.id = p_case and c.student_id = v_user and c.status <> 'cancelled') then
    raise exception 'Dossier de location introuvable.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.referrals r where r.rental_case_id = p_case and r.status <> 'cancelled') then
    raise exception 'already_used' using errcode = 'check_violation';
  end if;
  if v_code !~ '^[A-Z0-9]{6}$' then
    raise exception 'format' using errcode = 'check_violation';
  end if;
  v_problem := public.referral_code_problem(v_user, v_code);
  if v_problem is not null then
    raise exception '%', v_problem using errcode = 'check_violation';
  end if;

  perform public.ensure_wallet(v_user);
  select user_id into v_owner from public.wallets where referral_code = v_code;
  select * into v_settings from public.app_settings where id;

  insert into public.referrals (code, owner_id, used_by, rental_case_id, owner_reward_tnd, user_reward_tnd)
  values (v_code, v_owner, v_user, p_case, coalesce(v_settings.referral_owner_reward, 0), coalesce(v_settings.referral_user_reward, 0))
  returning id into v_id;

  -- Payment already confirmed: rewarded now.
  perform public.referral_settle(p_case);
  return jsonb_build_object('id', v_id, 'status', (select status from public.referrals where id = v_id));
end;
$$;

-- Booking payment confirmed (backoffice « Paiements de réservation ») → rewards.
create or replace function public.payments_referral_settle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'initial' and new.review_status = 'verified'
     and (tg_op = 'INSERT' or old.review_status is distinct from 'verified') then
    perform public.referral_settle(new.rental_case_id);
  end if;
  return new;
end;
$$;

drop trigger if exists payments_referral_settle on public.payments;
create trigger payments_referral_settle
after insert or update of review_status on public.payments
for each row execute function public.payments_referral_settle();

-- Rental case cancelled before the payment was confirmed → the code is freed.
create or replace function public.rental_cases_referral_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.referrals set status = 'cancelled', cancelled_at = now()
    where rental_case_id = new.id and status = 'pending';
  end if;
  return new;
end;
$$;

drop trigger if exists rental_cases_referral_cancel on public.rental_cases;
create trigger rental_cases_referral_cancel
after update of status on public.rental_cases
for each row execute function public.rental_cases_referral_cancel();

-- ---------------------------------------------------------------------------
-- 6. Lecture : étudiant et équipe
-- ---------------------------------------------------------------------------
create or replace function public.wallet_overview(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'balance_tnd', w.balance_tnd,
    'referral_code', w.referral_code,
    'start_amount_tnd', w.start_amount_tnd,
    'created_at', w.created_at,
    'transactions', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'amount_tnd', t.amount_tnd, 'balance_after_tnd', t.balance_after_tnd,
        'label', t.label, 'created_at', t.created_at) order by t.created_at desc)
      from (select * from public.wallet_transactions where user_id = w.user_id order by created_at desc limit 100) t), '[]'::jsonb),
    'referrals_rewarded', (select count(*) from public.referrals r where r.owner_id = w.user_id and r.status = 'rewarded'),
    'referrals_pending', (select count(*) from public.referrals r where r.owner_id = w.user_id and r.status = 'pending'),
    'used_code', (select jsonb_build_object('code', r.code, 'status', r.status, 'reward_tnd', r.user_reward_tnd)
                  from public.referrals r where r.used_by = w.user_id and r.status <> 'cancelled' limit 1)
  )
  from public.wallets w where w.user_id = p_user;
$$;

revoke execute on function public.wallet_overview(uuid) from public, anon, authenticated;

create or replace function public.student_wallet()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    return null;
  end if;
  perform public.ensure_wallet(v_user);
  return public.wallet_overview(v_user) || jsonb_build_object(
    'owner_reward_tnd', (select referral_owner_reward from public.app_settings where id),
    'user_reward_tnd', (select referral_user_reward from public.app_settings where id));
end;
$$;

-- Backoffice: wallet of a student (route id = student_profiles.id), with the referrals made with their code.
create or replace function public.staff_student_wallet(p_profile_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
begin
  if not public.staff_has_permission('students.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select user_id into v_user from public.student_profiles where id = p_profile_id;
  if v_user is null then
    return null;
  end if;
  perform public.ensure_wallet(v_user);
  return public.wallet_overview(v_user) || jsonb_build_object(
    'referrals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'code', r.code, 'status', r.status, 'created_at', r.created_at, 'rewarded_at', r.rewarded_at,
        'owner_reward_tnd', r.owner_reward_tnd, 'user_reward_tnd', r.user_reward_tnd,
        'role', case when r.owner_id = v_user then 'owner' else 'user' end,
        'other_profile_id', p.id,
        'other_name', nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
        'case_reference', c.reference) order by r.created_at desc)
      from public.referrals r
      left join public.student_profiles p on p.user_id = case when r.owner_id = v_user then r.used_by else r.owner_id end
      left join public.rental_cases c on c.id = r.rental_case_id
      where r.owner_id = v_user or r.used_by = v_user), '[]'::jsonb));
end;
$$;

revoke execute on function public.student_check_referral_code(text) from public, anon;
revoke execute on function public.student_apply_referral_code(uuid, text) from public, anon;
revoke execute on function public.student_wallet() from public, anon;
revoke execute on function public.staff_student_wallet(uuid) from public, anon;

grant execute on function public.student_check_referral_code(text) to authenticated;
grant execute on function public.student_apply_referral_code(uuid, text) to authenticated;
grant execute on function public.student_wallet() to authenticated;
grant execute on function public.staff_student_wallet(uuid) to authenticated;

notify pgrst, 'reload schema';
