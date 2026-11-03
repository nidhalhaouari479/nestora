-- Nestora · Calendriers de disponibilité (8h → 19h, créneaux d'une heure).
--
-- Deux sortes de calendriers :
--   * le calendrier Nestora (l'équipe qui fait les visites) : landlord_id IS NULL ;
--   * un calendrier par client (propriétaire) : landlord_id = le client.
--
-- Couleur d'une case (jour + heure), par ordre de priorité :
--   1. visite étudiant confirmée            → student_visit (vert, automatique, non modifiable)
--   2. case marquée à la main               → calendar_entries.kind
--   3. règle hebdomadaire (ex. dimanche)    → calendar_rules.kind (règle d'une heure > journée entière)
--   4. sinon                                 → open (libre)
-- Kinds : student_visit (vert) · client_meeting (bleu) · other (jaune) · blocked (rouge)
--         · open (libre, sert à lever une règle pour une date précise).
--
-- L'étudiant ne voit que les créneaux des 7 prochains jours libres À LA FOIS dans le calendrier
-- Nestora et dans celui du client propriétaire de la maison (visit_available_slots).
-- Accès : tables sans policy (RLS) ; le backoffice passe par le service role après avoir vérifié
-- le rôle (équipe) ou le compte client. L'étudiant passe par la fonction ci-dessous.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.calendar_kind as enum ('student_visit', 'client_meeting', 'other', 'blocked', 'open');
exception when duplicate_object then null; end $$;

create table if not exists public.calendar_entries (
  id uuid primary key default gen_random_uuid(),
  landlord_id uuid references public.landlords(id) on delete cascade,
  day date not null,
  hour smallint not null check (hour between 8 and 18),
  kind public.calendar_kind not null,
  label text not null default '' check (length(label) <= 120),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_entries_cell unique nulls not distinct (landlord_id, day, hour)
);

create index if not exists calendar_entries_range_idx on public.calendar_entries (landlord_id, day);

create table if not exists public.calendar_rules (
  id uuid primary key default gen_random_uuid(),
  landlord_id uuid references public.landlords(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = dimanche (extract(dow))
  hour smallint check (hour between 8 and 18),              -- null = toute la journée
  kind public.calendar_kind not null check (kind <> 'student_visit'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint calendar_rules_slot unique nulls not distinct (landlord_id, weekday, hour)
);

drop trigger if exists calendar_entries_set_updated_at on public.calendar_entries;
create trigger calendar_entries_set_updated_at
before update on public.calendar_entries
for each row execute function public.set_updated_at();

alter table public.calendar_entries enable row level security;
alter table public.calendar_rules enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Compte du client (portail client)
-- ---------------------------------------------------------------------------
alter table public.landlords
  add column if not exists user_id uuid unique references auth.users(id) on delete set null;


-- Client accounts (account_type = landlord in app metadata) must not create a student profile.
create or replace function public.create_student_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  phone text := nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone_number', ''), '\D', '', 'g'), '');
  gender_value text := new.raw_user_meta_data ->> 'gender';
begin
  -- Staff and client (landlord) accounts are created by the backoffice and never get a student profile.
  if coalesce(new.raw_app_meta_data ->> 'account_type', '') in ('staff', 'landlord') then
    return new;
  end if;

  insert into public.student_profiles (
    user_id, email, first_name, last_name, phone_country_code, phone_number, gender,
    preferred_channel, is_phone_verified, is_email_verified
  )
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'first_name', ''),
    coalesce(new.raw_user_meta_data ->> 'last_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone_country_code', '+216'),
    phone,
    case when gender_value in ('female', 'male') then gender_value::public.student_gender end,
    'sms',
    false,
    new.email_confirmed_at is not null
  )
  on conflict (user_id) where user_id is not null do update
  set email = excluded.email,
      is_email_verified = excluded.is_email_verified,
      updated_at = now();

  return new;
end;
$$;

-- Used by the backoffice (service role) to link a client to an existing Auth account.
create or replace function public.auth_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;

revoke execute on function public.auth_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_by_email(text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Couleur d'une case
-- ---------------------------------------------------------------------------
create or replace function public.calendar_cell_kind(p_landlord_id uuid, p_day date, p_hour int)
returns public.calendar_kind
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select 'student_visit'::public.calendar_kind
       from public.visit_requests v
       join public.listings l on l.id = v.listing_id
      where v.status = 'confirmed'
        and v.confirmed_date = p_day
        and v.slot_start < make_time(p_hour + 1, 0, 0)
        and v.slot_end > make_time(p_hour, 0, 0)
        and (p_landlord_id is null or l.landlord_id = p_landlord_id)
      limit 1),
    (select e.kind from public.calendar_entries e
      where e.landlord_id is not distinct from p_landlord_id and e.day = p_day and e.hour = p_hour),
    (select r.kind from public.calendar_rules r
      where r.landlord_id is not distinct from p_landlord_id
        and r.weekday = extract(dow from p_day)::int
        and (r.hour = p_hour or r.hour is null)
      order by r.hour nulls last
      limit 1),
    'open'::public.calendar_kind
  );
$$;

revoke execute on function public.calendar_cell_kind(uuid, date, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Créneaux proposés à l'étudiant (7 prochains jours, libres chez Nestora ET chez le client)
-- ---------------------------------------------------------------------------
create or replace function public.visit_available_slots(p_listing_id uuid)
returns table (day date, hour smallint)
language sql
stable
security definer
set search_path = public
as $$
  with clock as (
    select (now() at time zone 'Africa/Tunis')::date as today,
           extract(hour from now() at time zone 'Africa/Tunis')::int * 60
             + extract(minute from now() at time zone 'Africa/Tunis')::int as minutes
  ),
  listing as (
    select l.landlord_id from public.listings l where l.id = p_listing_id and l.status = 'published'
  )
  select (clock.today + o) as day, h::smallint as hour
  from clock, listing,
       generate_series(0, 6) as o,
       generate_series(8, 18) as h
  where (o > 0 or h * 60 > clock.minutes)
    and public.calendar_cell_kind(null, clock.today + o, h) = 'open'
    and (listing.landlord_id is null or public.calendar_cell_kind(listing.landlord_id, clock.today + o, h) = 'open')
  order by 1, 2;
$$;

revoke execute on function public.visit_available_slots(uuid) from public;
grant execute on function public.visit_available_slots(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Demande de visite : jusqu'à 3 jours, créneaux d'une heure pris parmi les disponibles
-- ---------------------------------------------------------------------------
create or replace function public.validate_visit_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_available_days integer;
  active_count integer;
begin
  if jsonb_typeof(new.proposed_slots) is distinct from 'array' then
    raise exception 'Choisis au moins un jour pour la visite.' using errcode = 'check_violation';
  end if;

  v_count := jsonb_array_length(new.proposed_slots);
  if v_count < 1 or v_count > 3 then
    raise exception 'Choisis de 1 à 3 jours.' using errcode = 'check_violation';
  end if;

  if exists (select 1 from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time) where p."date" is null or p."start" is null or p."end" is null) then
    raise exception 'Choisis un créneau pour chaque jour.' using errcode = 'check_violation';
  end if;

  if (select count(distinct p."date") from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time)) <> v_count then
    raise exception 'Un seul créneau par jour.' using errcode = 'check_violation';
  end if;

  if exists (select 1 from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time)
             where extract(minute from p."start") <> 0 or p."end" <> p."start" + interval '1 hour'
                or extract(hour from p."start") < 8 or extract(hour from p."start") > 18) then
    raise exception 'Créneau invalide.' using errcode = 'check_violation';
  end if;

  if not exists (select 1 from public.listings where id = new.listing_id and status = 'published') then
    raise exception 'Ce logement n''est plus disponible.' using errcode = 'check_violation';
  end if;

  -- Every proposal must still be free (Nestora + client), within the next 7 days and not past.
  if exists (
    select 1 from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time)
    where not exists (
      select 1 from public.visit_available_slots(new.listing_id) s
      where s.day = p."date" and s.hour = extract(hour from p."start")::int)
  ) then
    raise exception 'Un des créneaux choisis n''est plus disponible. Choisis-en un autre.' using errcode = 'check_violation';
  end if;

  -- With fewer than 3 available days, the student proposes all of them.
  select count(distinct s.day) into v_available_days from public.visit_available_slots(new.listing_id) s;
  if v_count < least(3, v_available_days) then
    raise exception 'Choisis % jours.', least(3, v_available_days) using errcode = 'check_violation';
  end if;

  select jsonb_agg(jsonb_build_object('date', p."date", 'start', to_char(p."start", 'HH24:MI'), 'end', to_char(p."end", 'HH24:MI')) order by p."date"),
         array_agg(p."date" order by p."date")
  into new.proposed_slots, new.preferred_dates
  from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time);

  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('visit_requests:' || new.student_id::text));

    if exists (
      select 1 from public.visit_requests
      where student_id = new.student_id
        and listing_id = new.listing_id
        and status in ('requested', 'slot_confirmation', 'confirmed')
    ) then
      raise exception 'Tu as déjà une demande de visite en cours pour ce logement.' using errcode = 'check_violation';
    end if;

    select p."start", p."end" into new.slot_start, new.slot_end
    from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time) order by p."date" limit 1;

    select count(*) into active_count
    from public.visit_requests
    where student_id = new.student_id
      and status in ('requested', 'slot_confirmation', 'confirmed');

    if active_count >= 3 then
      raise exception 'Tu as déjà trois visites actives.' using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Confirmation par l'équipe : le créneau doit toujours être libre des deux côtés
-- ---------------------------------------------------------------------------
create or replace function public.staff_confirm_visit(p_id uuid, p_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visit public.visit_requests;
  v_slot jsonb;
  v_landlord uuid;
  v_hour int;
begin
  if not public.staff_has_permission('visits.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_visit from public.visit_requests where id = p_id for update;
  if not found then
    raise exception 'Demande de visite introuvable.' using errcode = 'no_data_found';
  end if;
  if v_visit.status not in ('requested', 'slot_confirmation') then
    raise exception 'Cette demande n''est plus en attente.' using errcode = 'check_violation';
  end if;

  select item into v_slot from jsonb_array_elements(v_visit.proposed_slots) as item where (item ->> 'date')::date = p_date;
  if v_slot is null then
    raise exception 'Choisis une des dates proposées par l''étudiant.' using errcode = 'check_violation';
  end if;

  -- Serialise confirmations so two agents cannot book the same slot at the same time.
  perform pg_advisory_xact_lock(hashtext('calendar_confirm'));
  select landlord_id into v_landlord from public.listings where id = v_visit.listing_id;
  for v_hour in extract(hour from (v_slot ->> 'start')::time)::int .. greatest(extract(hour from (v_slot ->> 'start')::time)::int, extract(hour from ((v_slot ->> 'end')::time - interval '1 minute'))::int) loop
    if v_hour between 8 and 18 and (
      public.calendar_cell_kind(null, p_date, v_hour) <> 'open'
      or (v_landlord is not null and public.calendar_cell_kind(v_landlord, p_date, v_hour) <> 'open')
    ) then
      raise exception 'Ce créneau n''est plus libre dans le calendrier Nestora ou celui du client. Choisis une autre date.' using errcode = 'check_violation';
    end if;
  end loop;

  update public.visit_requests set
    status = 'confirmed',
    confirmed_date = p_date,
    confirmed_at = now(),
    slot_start = (v_slot ->> 'start')::time,
    slot_end = (v_slot ->> 'end')::time
  where id = p_id;
end;
$$;

revoke execute on function public.staff_confirm_visit(uuid, date) from public, anon;
grant execute on function public.staff_confirm_visit(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Permission : gérer le calendrier Nestora (copiée vers tous les rôles par le trigger existant)
-- ---------------------------------------------------------------------------
insert into public.staff_role_permissions (role, permission)
values ('super_admin', 'planning.manage')
on conflict do nothing;

notify pgrst, 'reload schema';
