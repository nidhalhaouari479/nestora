-- Nestora · Un seul pourcentage Nestora : celui des Réglages.
-- À appliquer après 202611090007_listing_markup.sql.
--
-- Le pourcentage des Réglages est ajouté au prix saisi de chaque maison. La part de Nestora est
-- donc l'écart entre le prix affiché (payé par l'étudiant) et le prix saisi (celui du propriétaire).
-- Il n'y a plus de taux par client (landlords.commission_rate est supprimé).
--
--   • lease_contracts.owner_rent_tnd   : loyer saisi = part du propriétaire.
--     lease_contracts.monthly_rent_tnd : loyer payé par l'étudiant = loyer saisi + pourcentage.
--   • Relevé mensuel : part Nestora = loyer étudiant − loyer saisi ; net client = loyer saisi.
--     Client responsable : il encaisse le loyer étudiant et verse la part Nestora.
--     Mandat complet    : Nestora encaisse le loyer étudiant et verse le loyer saisi au client.
--   • landlord_contracts.commission_rate garde le pourcentage des Réglages au moment de la signature.

alter table public.lease_contracts add column if not exists owner_rent_tnd integer;
-- Leases created before: no percentage was applied, the owner received the whole rent.
update public.lease_contracts set owner_rent_tnd = monthly_rent_tnd where owner_rent_tnd is null;
alter table public.lease_contracts alter column owner_rent_tnd set not null;
do $$ begin
  alter table public.lease_contracts add constraint lease_contracts_owner_rent_check
    check (owner_rent_tnd > 0 and owner_rent_tnd <= monthly_rent_tnd);
exception when duplicate_object then null; end $$;

alter table public.landlords drop column if exists commission_rate;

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
  select l.landlord_id, l.id, v_month, l.collected_by, l.monthly_rent_tnd,
         round((l.monthly_rent_tnd - l.owner_rent_tnd) * 100.0 / l.owner_rent_tnd, 2),
         l.monthly_rent_tnd - l.owner_rent_tnd,
         l.owner_rent_tnd,
         auth.uid()
  from public.lease_contracts l
  where l.status = 'active'
    and l.start_date <= v_end and l.end_date >= v_month
    and (p_landlord_id is null or l.landlord_id = p_landlord_id)
  on conflict (lease_contract_id, month) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
