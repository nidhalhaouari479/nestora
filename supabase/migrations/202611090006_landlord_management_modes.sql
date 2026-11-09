-- Nestora · Deux types de clients (propriétaires), contrats et finances.
-- À appliquer après 202611090005_notifications.sql.
--
-- Type de client (landlords.management_mode), choisi à la création avec un interrupteur :
--   • 'direct'    : client responsable. Il est en contact avec l'étudiant, encaisse lui-même le
--                   loyer et doit chaque mois à Nestora une commission (% du loyer).
--                   Il voit toutes les coordonnées des étudiants qui louent ses maisons.
--   • 'delegated' : mandat complet. Le client confie tout à Nestora : Nestora encaisse le loyer,
--                   garde ses frais de gestion (% du loyer) et lui verse le reste.
--                   Il ne voit que le nom et le numéro des étudiants.
--
-- Contrats :
--   • landlord_contracts : contrat entre le client et Nestora (type, %, dates, statut). Un seul actif.
--   • lease_contracts    : contrats avec les étudiants (maison, loyer, caution, dates). Signés par
--                          le client (direct) ou par Nestora pour son compte (delegated).
-- Finances :
--   • landlord_statements : une ligne par bail et par mois, générée par l'équipe
--     (staff_generate_landlord_statements). Montants figés à la génération.
--     direct    : due (commission à payer à Nestora) → settled (commission reçue).
--     delegated : due (loyer attendu) → collected (loyer encaissé par Nestora) → settled (versé au client).

-- ---------------------------------------------------------------------------
-- 1. Type de client
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.landlord_mode as enum ('direct', 'delegated');
exception when duplicate_object then null; end $$;

alter table public.landlords
  add column if not exists management_mode public.landlord_mode not null default 'delegated',
  add column if not exists commission_rate numeric(5,2) not null default 10 check (commission_rate >= 0 and commission_rate <= 100),
  add column if not exists bank_name text check (bank_name is null or length(bank_name) <= 120),
  add column if not exists rib text check (rib is null or length(rib) <= 60);

insert into public.staff_role_permissions (role, permission) values ('super_admin', 'landlord_finance.manage')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2. Contrat client ↔ Nestora
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.contract_status as enum ('draft', 'active', 'ended', 'cancelled');
exception when duplicate_object then null; end $$;

create table if not exists public.landlord_contracts (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default 'CTN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  landlord_id uuid not null references public.landlords(id) on delete cascade,
  management_mode public.landlord_mode not null,
  commission_rate numeric(5,2) not null check (commission_rate >= 0 and commission_rate <= 100),
  start_date date not null,
  end_date date,
  status public.contract_status not null default 'draft',
  signed_on date,
  document_url text check (document_url is null or document_url ~* '^https?://'),
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);

create index if not exists landlord_contracts_landlord_idx on public.landlord_contracts (landlord_id, start_date desc);
create unique index if not exists landlord_contracts_one_active on public.landlord_contracts (landlord_id) where status = 'active';

drop trigger if exists landlord_contracts_set_updated_at on public.landlord_contracts;
create trigger landlord_contracts_set_updated_at before update on public.landlord_contracts
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Contrats avec les étudiants (baux)
-- ---------------------------------------------------------------------------
create table if not exists public.lease_contracts (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default 'BAI-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  landlord_id uuid not null references public.landlords(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete restrict,
  rental_case_id uuid references public.rental_cases(id) on delete set null,
  student_id uuid references auth.users(id) on delete set null,
  student_name text not null check (length(trim(student_name)) >= 2),
  student_phone text not null check (length(regexp_replace(student_phone, '\D', '', 'g')) >= 8),
  monthly_rent_tnd integer not null check (monthly_rent_tnd > 0),
  deposit_tnd integer not null default 0 check (deposit_tnd >= 0),
  start_date date not null,
  end_date date not null,
  -- Who collects the rent, fixed when the lease is created (the client's type at that time).
  collected_by public.landlord_mode not null,
  status public.contract_status not null default 'draft',
  signed_on date,
  document_url text check (document_url is null or document_url ~* '^https?://'),
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create index if not exists lease_contracts_landlord_idx on public.lease_contracts (landlord_id, start_date desc);
create index if not exists lease_contracts_student_idx on public.lease_contracts (student_id);

drop trigger if exists lease_contracts_set_updated_at on public.lease_contracts;
create trigger lease_contracts_set_updated_at before update on public.lease_contracts
for each row execute function public.set_updated_at();

-- The house must belong to the client of the lease.
create or replace function public.lease_contracts_check_listing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.listings where id = new.listing_id and landlord_id = new.landlord_id) then
    raise exception 'listing_not_owned' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists lease_contracts_check_listing on public.lease_contracts;
create trigger lease_contracts_check_listing before insert or update of listing_id, landlord_id on public.lease_contracts
for each row execute function public.lease_contracts_check_listing();

-- ---------------------------------------------------------------------------
-- 4. Relevés financiers mensuels
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.statement_status as enum ('due', 'collected', 'settled');
exception when duplicate_object then null; end $$;

create table if not exists public.landlord_statements (
  id uuid primary key default gen_random_uuid(),
  landlord_id uuid not null references public.landlords(id) on delete cascade,
  lease_contract_id uuid not null references public.lease_contracts(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  management_mode public.landlord_mode not null,
  rent_tnd integer not null check (rent_tnd >= 0),
  commission_rate numeric(5,2) not null,
  commission_tnd numeric(12,2) not null check (commission_tnd >= 0),
  net_to_landlord_tnd numeric(12,2) not null,
  status public.statement_status not null default 'due',
  collected_at timestamptz,
  settled_at timestamptz,
  payment_reference text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lease_contract_id, month),
  -- A client in direct mode collects the rent himself: Nestora never marks it as collected.
  check (not (management_mode = 'direct' and status = 'collected'))
);

create index if not exists landlord_statements_landlord_idx on public.landlord_statements (landlord_id, month desc);

drop trigger if exists landlord_statements_set_updated_at on public.landlord_statements;
create trigger landlord_statements_set_updated_at before update on public.landlord_statements
for each row execute function public.set_updated_at();

-- One line per active lease covering the month. Already generated lines are kept as they are.
-- Rate: the client's active Nestora contract, otherwise the rate on the client record.
create or replace function public.staff_generate_landlord_statements(p_month date, p_landlord_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_count integer;
begin
  if not public.staff_has_permission('landlord_finance.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.landlord_statements
    (landlord_id, lease_contract_id, month, management_mode, rent_tnd, commission_rate, commission_tnd, net_to_landlord_tnd, created_by)
  select l.landlord_id, l.id, v_month, l.collected_by, l.monthly_rent_tnd, r.rate,
         round(l.monthly_rent_tnd * r.rate / 100, 2),
         l.monthly_rent_tnd - round(l.monthly_rent_tnd * r.rate / 100, 2),
         auth.uid()
  from public.lease_contracts l
  join public.landlords d on d.id = l.landlord_id
  cross join lateral (
    select coalesce((select c.commission_rate from public.landlord_contracts c
                     where c.landlord_id = l.landlord_id and c.status = 'active' limit 1), d.commission_rate) as rate
  ) r
  where l.status = 'active'
    and l.start_date <= v_end and l.end_date >= v_month
    and (p_landlord_id is null or l.landlord_id = p_landlord_id)
  on conflict (lease_contract_id, month) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.staff_generate_landlord_statements(date, uuid) from public, anon;
grant execute on function public.staff_generate_landlord_statements(date, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. RLS : l'équipe lit avec landlords.view ; contrats = landlords.manage ; finances = landlord_finance.manage.
-- Le portail client lit avec la clé de service, toujours filtré sur son propre landlord_id.
-- ---------------------------------------------------------------------------
alter table public.landlord_contracts enable row level security;
alter table public.lease_contracts enable row level security;
alter table public.landlord_statements enable row level security;

drop policy if exists "Staff read landlord contracts" on public.landlord_contracts;
create policy "Staff read landlord contracts" on public.landlord_contracts
for select to authenticated using (public.staff_has_permission('landlords.view'));
drop policy if exists "Staff write landlord contracts" on public.landlord_contracts;
create policy "Staff write landlord contracts" on public.landlord_contracts
for all to authenticated using (public.staff_has_permission('landlords.manage'))
with check (public.staff_has_permission('landlords.manage'));

drop policy if exists "Staff read lease contracts" on public.lease_contracts;
create policy "Staff read lease contracts" on public.lease_contracts
for select to authenticated using (public.staff_has_permission('landlords.view'));
drop policy if exists "Staff write lease contracts" on public.lease_contracts;
create policy "Staff write lease contracts" on public.lease_contracts
for all to authenticated using (public.staff_has_permission('landlords.manage'))
with check (public.staff_has_permission('landlords.manage'));

drop policy if exists "Staff read landlord statements" on public.landlord_statements;
create policy "Staff read landlord statements" on public.landlord_statements
for select to authenticated using (public.staff_has_permission('landlords.view'));
drop policy if exists "Staff update landlord statements" on public.landlord_statements;
create policy "Staff update landlord statements" on public.landlord_statements
for update to authenticated using (public.staff_has_permission('landlord_finance.manage'))
with check (public.staff_has_permission('landlord_finance.manage'));
