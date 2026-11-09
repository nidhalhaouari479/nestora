-- Nestora · Règles visites / options 24 h + Réglages du backoffice.
-- À appliquer après 202611090002_student_my_housing_payments.sql.
--
-- Visites :
--   • chaque étudiant a 3 visites gratuites ;
--   • une visite annulée (par l'étudiant ou l'équipe) avant le rendez-vous ne compte pas ;
--   • une visite effectuée (status = 'completed') compte, sauf si l'étudiant loue ensuite ce
--     logement (dossier de location non annulé sur la même maison) ;
--   • une demande active gratuite réserve une des 3 places, pour ne pas dépasser le quota ;
--   • au-delà, la demande est payante : visit_requests.fee_tnd = frais d'une visite (Réglages).
--   • l'équipe marque une visite confirmée comme « effectuée » (staff_complete_visit).
-- Options 24 h :
--   • 3 étudiants maximum par maison en même temps (hold_slots_total entre 0 et 3) ;
--   • 2 options actives maximum par étudiant en même temps ('student_limit') ;
--   • inchangé : libération impossible dans les 3 dernières heures, option expirée → 48 h de
--     suspension des nouvelles options.
-- Réglages (une seule ligne, app_settings) : nom de la banque, RIB, frais d'une visite.

-- ---------------------------------------------------------------------------
-- 1. Réglages
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  company_bank_name text not null default '' check (length(company_bank_name) <= 120),
  company_rib text not null default '' check (length(company_rib) <= 60),
  visit_fee_tnd integer not null default 0 check (visit_fee_tnd between 0 and 10000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.app_settings (id) values (true) on conflict (id) do nothing;

alter table public.app_settings enable row level security;

insert into public.staff_role_permissions (role, permission) values ('super_admin', 'settings.manage')
on conflict do nothing;

drop policy if exists "Staff read settings" on public.app_settings;
create policy "Staff read settings" on public.app_settings
for select to authenticated using (public.staff_has_permission('settings.manage'));

drop policy if exists "Staff update settings" on public.app_settings;
create policy "Staff update settings" on public.app_settings
for update to authenticated using (public.staff_has_permission('settings.manage'))
with check (public.staff_has_permission('settings.manage'));

-- What the student app needs: bank, RIB (Instant Booking) and the visit fee.
create or replace function public.public_app_settings()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('company_bank_name', s.company_bank_name, 'company_rib', s.company_rib, 'visit_fee_tnd', s.visit_fee_tnd)
  from public.app_settings s where s.id;
$$;

revoke execute on function public.public_app_settings() from public;
grant execute on function public.public_app_settings() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Visites gratuites
-- ---------------------------------------------------------------------------
alter table public.visit_requests
  add column if not exists fee_tnd integer not null default 0 check (fee_tnd >= 0);

create or replace function public.free_visits_total() returns integer language sql immutable as $$ select 3 $$;

-- Free visits already used (or reserved by an active free request) by a student.
create or replace function public.student_free_visits_used(p_student uuid, p_exclude uuid default null)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select ((
    select count(*) from public.visit_requests v
     where v.student_id = p_student
       and v.status = 'completed'
       and v.id is distinct from p_exclude
       and not exists (
         select 1 from public.rental_cases c
          where c.student_id = p_student and c.listing_id = v.listing_id and c.status <> 'cancelled')
  ) + (
    select count(*) from public.visit_requests v
     where v.student_id = p_student
       and v.status in ('requested', 'slot_confirmation', 'confirmed')
       and v.fee_tnd = 0
       and v.id is distinct from p_exclude
  ))::integer;
$$;

revoke execute on function public.student_free_visits_used(uuid, uuid) from public, anon, authenticated;

create or replace function public.visit_request_set_fee()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.student_free_visits_used(new.student_id, new.id) >= public.free_visits_total() then
    new.fee_tnd := coalesce((select visit_fee_tnd from public.app_settings where id), 0);
  else
    new.fee_tnd := 0;
  end if;
  return new;
end;
$$;

drop trigger if exists visit_requests_set_fee on public.visit_requests;
create trigger visit_requests_set_fee
before insert on public.visit_requests
for each row execute function public.visit_request_set_fee();

-- Quota shown to the student before sending a request.
create or replace function public.student_visit_quota()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_used integer;
begin
  if v_user is null then
    return jsonb_build_object('free_total', public.free_visits_total(), 'free_used', 0, 'free_left', public.free_visits_total(),
      'visit_fee_tnd', coalesce((select visit_fee_tnd from public.app_settings where id), 0));
  end if;
  v_used := public.student_free_visits_used(v_user);
  return jsonb_build_object(
    'free_total', public.free_visits_total(),
    'free_used', least(v_used, public.free_visits_total()),
    'free_left', greatest(public.free_visits_total() - v_used, 0),
    'visit_fee_tnd', coalesce((select visit_fee_tnd from public.app_settings where id), 0));
end;
$$;

revoke execute on function public.student_visit_quota() from public;
grant execute on function public.student_visit_quota() to anon, authenticated;

-- The team marks a confirmed visit as done (the student came to the appointment).
create or replace function public.staff_complete_visit(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.staff_has_permission('visits.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.visit_requests set status = 'completed' where id = p_id and status = 'confirmed';
  if not found then
    raise exception 'Seule une visite confirmée peut être marquée comme effectuée.' using errcode = 'check_violation';
  end if;
end;
$$;

revoke execute on function public.staff_complete_visit(uuid) from public, anon;
grant execute on function public.staff_complete_visit(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Options 24 h : 3 par maison, 2 par étudiant
-- ---------------------------------------------------------------------------
update public.listings
set hold_slots_total = least(hold_slots_total, 3),
    hold_slots_available = least(hold_slots_available, least(hold_slots_total, 3))
where hold_slots_total > 3 or hold_slots_available > 3;

alter table public.listings drop constraint if exists listings_hold_slots_max_three;
alter table public.listings add constraint listings_hold_slots_max_three
  check (hold_slots_total between 0 and 3 and hold_slots_available between 0 and 3);

create or replace function public.student_holds_limit() returns integer language sql immutable as $$ select 2 $$;

create or replace function public.student_hold_overview(p_listing uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  perform public.holds_settle();
  return (
    select jsonb_build_object(
      'now', now(),
      'listing_status', l.status,
      'slots_total', l.hold_slots_total,
      'active_count', (select count(*) from public.holds h where h.listing_id = l.id and h.status = 'active'),
      'next_expiry', (select min(h.expires_at) from public.holds h where h.listing_id = l.id and h.status = 'active'),
      'my_hold_id', (select h.id from public.holds h where h.listing_id = l.id and h.student_id = v_user and h.status = 'active'),
      'my_active_count', (select count(*) from public.holds h where h.student_id = v_user and h.status = 'active'),
      'my_limit', public.student_holds_limit(),
      'suspended_until', (select max(s.ends_at) from public.student_suspensions s where s.student_id = v_user and s.ends_at > now())
    )
    from public.listings l where l.id = p_listing
  );
end;
$$;

create or replace function public.student_place_hold(p_listing uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_listing public.listings;
  v_existing uuid;
  v_active integer;
  v_mine integer;
  v_name text;
  v_id uuid;
  v_until timestamptz;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.holds_settle();

  select * into v_listing from public.listings where id = p_listing for update;
  if not found or v_listing.status <> 'published' then
    raise exception 'Ce logement n''est plus disponible.' using errcode = 'check_violation';
  end if;

  select id into v_existing from public.holds where listing_id = p_listing and student_id = v_user and status = 'active';
  if v_existing is not null then
    return v_existing;
  end if;

  select max(ends_at) into v_until from public.student_suspensions where student_id = v_user and ends_at > now();
  if v_until is not null then
    raise exception 'suspended' using errcode = 'check_violation', detail = v_until::text;
  end if;

  -- Two active options per student at the same time.
  select count(*) into v_mine from public.holds where student_id = v_user and status = 'active';
  if v_mine >= public.student_holds_limit() then
    raise exception 'student_limit' using errcode = 'check_violation';
  end if;

  -- Three students per listing at the same time.
  select count(*) into v_active from public.holds where listing_id = p_listing and status = 'active';
  if v_active >= least(v_listing.hold_slots_total, 3) then
    raise exception 'slots_full' using errcode = 'check_violation';
  end if;

  select nullif(trim(coalesce(first_name, '') || ' ' || left(coalesce(last_name, ''), 1) || case when coalesce(last_name, '') <> '' then '.' else '' end), '')
  into v_name from public.student_profiles where user_id = v_user;

  insert into public.holds (listing_id, student_id, student_name, status, expires_at)
  values (p_listing, v_user, coalesce(v_name, 'Étudiant'), 'active', now() + public.hold_duration())
  returning id into v_id;

  update public.listings set hold_slots_available = greatest(least(hold_slots_total, 3) - v_active - 1, 0) where id = p_listing;
  return v_id;
end;
$$;

revoke execute on function public.student_hold_overview(uuid) from public;
revoke execute on function public.student_place_hold(uuid) from public, anon;
grant execute on function public.student_hold_overview(uuid) to anon, authenticated;
grant execute on function public.student_place_hold(uuid) to authenticated;

notify pgrst, 'reload schema';
