-- Nestora · Deux pourcentages Nestora : un côté étudiant, un côté client (propriétaire).
-- À appliquer après 202611250005_phone_demo_verification.sql.
--
--   • Pourcentage étudiant (listing_markup_pct, inchangé) : AJOUTÉ au prix saisi de chaque maison.
--     L'étudiant paie prix saisi + pourcentage étudiant.
--   • Pourcentage client (client_commission_pct, nouveau) : RETENU sur le prix saisi.
--     Le client reçoit prix saisi − pourcentage client.
--   • Part Nestora = (loyer étudiant − loyer saisi) + retenue client.
--
-- Exemple : maison saisie à 500 TND, 10 % étudiant, 5 % client →
--   l'étudiant paie 550 TND, le client reçoit 475 TND, Nestora garde 75 TND.
--
-- Le pourcentage client est figé à la création de chaque bail (lease_contracts.client_commission_pct)
-- et de chaque contrat client (landlord_contracts.client_commission_rate), comme le pourcentage
-- étudiant : modifier les Réglages ne change pas les baux existants. Les baux créés avant cette
-- migration gardent 0 % côté client (leurs relevés ne changent pas).

-- ---------------------------------------------------------------------------
-- 1. Réglage
-- ---------------------------------------------------------------------------
alter table public.app_settings
  add column if not exists client_commission_pct numeric(5,2) not null default 0
    check (client_commission_pct >= 0 and client_commission_pct < 100);

create or replace function public.current_client_commission_pct()
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select client_commission_pct from public.app_settings where id), 0)
$$;

-- ---------------------------------------------------------------------------
-- 2. Taux figés sur les contrats et les baux
-- ---------------------------------------------------------------------------
alter table public.landlord_contracts
  add column if not exists client_commission_rate numeric(5,2) not null default 0
    check (client_commission_rate >= 0 and client_commission_rate < 100);

alter table public.lease_contracts
  add column if not exists client_commission_pct numeric(5,2) not null default 0
    check (client_commission_pct >= 0 and client_commission_pct < 100);

-- New lease → current client percentage, whatever the writer (backoffice, SQL…).
create or replace function public.lease_contracts_set_client_commission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.client_commission_pct := public.current_client_commission_pct();
  return new;
end;
$$;

drop trigger if exists lease_contracts_set_client_commission on public.lease_contracts;
create trigger lease_contracts_set_client_commission
before insert on public.lease_contracts
for each row execute function public.lease_contracts_set_client_commission();

create or replace function public.landlord_contracts_set_client_commission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.client_commission_rate := public.current_client_commission_pct();
  return new;
end;
$$;

drop trigger if exists landlord_contracts_set_client_commission on public.landlord_contracts;
create trigger landlord_contracts_set_client_commission
before insert on public.landlord_contracts
for each row execute function public.landlord_contracts_set_client_commission();

-- ---------------------------------------------------------------------------
-- 3. Relevés mensuels : part Nestora = majoration étudiant + retenue client
-- ---------------------------------------------------------------------------
alter table public.landlord_statements
  add column if not exists client_commission_rate numeric(5,2) not null default 0,
  add column if not exists client_commission_tnd numeric(12,2) not null default 0 check (client_commission_tnd >= 0);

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
    (landlord_id, lease_contract_id, month, management_mode, rent_tnd, commission_rate, commission_tnd, net_to_landlord_tnd,
     client_commission_rate, client_commission_tnd, due_date, created_by)
  select l.landlord_id, l.id, v_month, l.collected_by, l.monthly_rent_tnd,
         round((l.monthly_rent_tnd - l.owner_rent_tnd) * 100.0 / l.owner_rent_tnd, 2),
         (l.monthly_rent_tnd - l.owner_rent_tnd) + c.retained,
         l.owner_rent_tnd - c.retained,
         l.client_commission_pct,
         c.retained,
         v_month + (least(l.rent_due_day, extract(day from v_end)::int) - 1),
         auth.uid()
  from public.lease_contracts l
  cross join lateral (select round(l.owner_rent_tnd * l.client_commission_pct / 100.0, 2) as retained) c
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

notify pgrst, 'reload schema';
