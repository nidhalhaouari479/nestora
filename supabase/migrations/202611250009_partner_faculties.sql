-- Nestora · Facultés partenaires : réduction sur le loyer des étudiants.
-- À appliquer après 202611250008_landlord_verification.sql.
--
--   • Une faculté marquée partenaire a un pourcentage de réduction et un nombre de mois.
--   • L'étudiant voit une étoile ★ sur les facultés partenaires quand il choisit la sienne.
--   • Pour en profiter, sa faculté doit être VÉRIFIÉE (justificatif accepté par l'équipe) et
--     correspondre à la faculté de son profil au moment où son bail est créé.
--   • La réduction est figée sur le bail (lease_contracts.partner_discount_*) et appliquée aux
--     N premiers mois du bail dans les relevés mensuels.
--   • C'est Nestora qui paie la réduction : l'étudiant paie loyer − réduction, le client reçoit
--     exactement le même net, la part Nestora baisse d'autant. La réduction d'un mois ne peut pas
--     dépasser la part Nestora de ce mois (la part Nestora ne devient jamais négative).

-- ---------------------------------------------------------------------------
-- 1. Faculté partenaire
-- ---------------------------------------------------------------------------
alter table public.universities
  add column if not exists is_partner boolean not null default false,
  add column if not exists partner_discount_pct numeric(5,2) check (partner_discount_pct is null or (partner_discount_pct > 0 and partner_discount_pct <= 100)),
  add column if not exists partner_discount_months integer check (partner_discount_months is null or partner_discount_months between 1 and 24);

do $$ begin
  alter table public.universities add constraint universities_partner_terms
    check (not is_partner or (partner_discount_pct is not null and partner_discount_months is not null));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 2. Éligibilité : faculté du profil = faculté vérifiée, et partenaire
-- ---------------------------------------------------------------------------
create or replace function public.student_partner_discount(p_user uuid)
returns table (university_id text, discount_pct numeric, discount_months integer)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.partner_discount_pct, u.partner_discount_months
  from public.student_profiles p
  join public.universities u on u.id = p.university_id and u.is_partner
  where p.user_id = p_user
    and (public.student_latest_verification(p_user, 'faculty')).status = 'approved'
    and (public.student_latest_verification(p_user, 'faculty')).university_id = p.university_id;
$$;

revoke execute on function public.student_partner_discount(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Réduction figée sur le bail
-- ---------------------------------------------------------------------------
alter table public.lease_contracts
  add column if not exists partner_discount_pct numeric(5,2) not null default 0 check (partner_discount_pct >= 0 and partner_discount_pct <= 100),
  add column if not exists partner_discount_months integer not null default 0 check (partner_discount_months between 0 and 24),
  add column if not exists partner_university_id text references public.universities(id) on delete set null;

create or replace function public.lease_contracts_set_partner_discount()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_discount record;
begin
  new.partner_discount_pct := 0;
  new.partner_discount_months := 0;
  new.partner_university_id := null;
  if new.student_id is not null then
    select * into v_discount from public.student_partner_discount(new.student_id) limit 1;
    if v_discount.university_id is not null then
      new.partner_discount_pct := v_discount.discount_pct;
      new.partner_discount_months := v_discount.discount_months;
      new.partner_university_id := v_discount.university_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists lease_contracts_set_partner_discount on public.lease_contracts;
create trigger lease_contracts_set_partner_discount
before insert on public.lease_contracts
for each row execute function public.lease_contracts_set_partner_discount();

-- ---------------------------------------------------------------------------
-- 4. Relevés : réduction sur les N premiers mois, payée par Nestora
-- ---------------------------------------------------------------------------
alter table public.landlord_statements
  add column if not exists partner_discount_pct numeric(5,2) not null default 0,
  add column if not exists partner_discount_tnd integer not null default 0 check (partner_discount_tnd >= 0);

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
     client_commission_rate, client_commission_tnd, partner_discount_pct, partner_discount_tnd, due_date, created_by)
  select l.landlord_id, l.id, v_month, l.collected_by,
         l.monthly_rent_tnd - d.amount,
         round((l.monthly_rent_tnd - l.owner_rent_tnd) * 100.0 / l.owner_rent_tnd, 2),
         s.share - d.amount,
         l.owner_rent_tnd - c.retained,
         l.client_commission_pct,
         c.retained,
         case when d.amount > 0 then l.partner_discount_pct else 0 end,
         d.amount,
         v_month + (least(l.rent_due_day, extract(day from v_end)::int) - 1),
         auth.uid()
  from public.lease_contracts l
  cross join lateral (select round(l.owner_rent_tnd * l.client_commission_pct / 100.0, 2) as retained) c
  cross join lateral (select (l.monthly_rent_tnd - l.owner_rent_tnd) + c.retained as share) s
  -- Month 1 = month of the lease start.
  cross join lateral (select (extract(year from v_month) - extract(year from l.start_date)) * 12
                           + extract(month from v_month) - extract(month from l.start_date) + 1 as n) m
  cross join lateral (select case when l.partner_discount_pct > 0 and m.n between 1 and l.partner_discount_months
                                  then least(round(l.monthly_rent_tnd * l.partner_discount_pct / 100.0)::integer, greatest(floor(s.share)::integer, 0))
                                  else 0 end as amount) d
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
-- 5. Profil étudiant : offre partenaire de sa faculté
-- ---------------------------------------------------------------------------
create or replace function public.student_verification_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.student_profiles;
  v_identity public.student_verifications;
  v_faculty public.student_verifications;
  v_photo public.student_verifications;
  v_university public.universities;
  v_email_verified boolean;
  v_email text;
  v_done integer;
begin
  if v_user is null then
    return null;
  end if;
  select * into v_profile from public.student_profiles where user_id = v_user;
  select * into v_university from public.universities where id = v_profile.university_id;
  select coalesce(v_profile.is_email_verified, false) or u.email_confirmed_at is not null, coalesce(v_profile.email, u.email)
  into v_email_verified, v_email
  from auth.users u where u.id = v_user;
  v_identity := public.student_latest_verification(v_user, 'identity');
  v_faculty := public.student_latest_verification(v_user, 'faculty');
  v_photo := public.student_latest_verification(v_user, 'photo');
  v_done := (v_identity.status is not distinct from 'approved')::int + (v_faculty.status is not distinct from 'approved')::int
          + (v_photo.status is not distinct from 'approved')::int + coalesce(v_profile.is_phone_verified, false)::int
          + coalesce(v_email_verified, false)::int;

  return jsonb_build_object(
    'identity', public.verification_json(v_identity),
    'faculty', public.verification_json(v_faculty),
    'photo', public.verification_json(v_photo),
    'photo_path', (select v.file_paths[1] from public.student_verifications v
                   where v.user_id = v_user and v.kind = 'photo' and v.status in ('pending', 'approved') order by v.submitted_at desc limit 1),
    'email', jsonb_build_object('verified', coalesce(v_email_verified, false), 'address', v_email),
    'phone', jsonb_build_object('verified', coalesce(v_profile.is_phone_verified, false),
                                'number', case when v_profile.phone_number is not null then v_profile.phone_country_code || ' ' || v_profile.phone_number end),
    'university_id', v_profile.university_id,
    'university_name', v_university.name,
    'partner', case when coalesce(v_university.is_partner, false) then jsonb_build_object(
      'discount_pct', v_university.partner_discount_pct,
      'discount_months', v_university.partner_discount_months,
      'eligible', exists (select 1 from public.student_partner_discount(v_user))) end,
    'identity_ready', public.student_identity_ready(v_user),
    'done', v_done,
    'total', 5);
end;
$$;

revoke execute on function public.student_verification_status() from public, anon;
grant execute on function public.student_verification_status() to authenticated;

notify pgrst, 'reload schema';
