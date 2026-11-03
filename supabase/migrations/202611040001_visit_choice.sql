-- Nestora · Choix du créneau de visite par l'équipe OU par le client (propriétaire).
-- À appliquer après 202611030001_calendars.sql.
--
-- L'étudiant propose jusqu'à 3 créneaux. L'équipe (backoffice) ou le client (portail client)
-- accepte l'un d'eux ou choisit un autre créneau d'une heure entre 8h et 19h, dans les 30 prochains
-- jours. Le créneau doit être libre dans le calendrier Nestora ET dans celui du client ; une fois
-- confirmée, la visite apparaît en vert dans les deux calendriers.

-- Créneau libre des deux côtés (Nestora + client de la maison).
create or replace function public.calendar_slot_free(p_landlord_id uuid, p_day date, p_hour int)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_hour between 8 and 18
     and public.calendar_cell_kind(null, p_day, p_hour) = 'open'
     and (p_landlord_id is null or public.calendar_cell_kind(p_landlord_id, p_day, p_hour) = 'open');
$$;

revoke execute on function public.calendar_slot_free(uuid, date, int) from public, anon, authenticated;
grant execute on function public.calendar_slot_free(uuid, date, int) to service_role;

-- Shared confirmation: one-hour slot starting at p_hour on p_date.
create or replace function public.confirm_visit_slot_core(p_id uuid, p_date date, p_hour int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  tz constant text := 'Africa/Tunis';
  v_today date := (now() at time zone tz)::date;
  v_now_hour int := extract(hour from now() at time zone tz)::int;
  v_visit public.visit_requests;
  v_landlord uuid;
begin
  if p_hour is null or p_hour < 8 or p_hour > 18 then
    raise exception 'Choisis une heure entre 8h et 18h.' using errcode = 'check_violation';
  end if;
  if p_date is null or p_date < v_today or p_date > v_today + 30 or (p_date = v_today and p_hour <= v_now_hour) then
    raise exception 'Choisis un créneau à venir (30 prochains jours).' using errcode = 'check_violation';
  end if;

  select * into v_visit from public.visit_requests where id = p_id for update;
  if not found then
    raise exception 'Demande de visite introuvable.' using errcode = 'no_data_found';
  end if;
  if v_visit.status not in ('requested', 'slot_confirmation') then
    raise exception 'Cette demande n''est plus en attente.' using errcode = 'check_violation';
  end if;

  perform pg_advisory_xact_lock(hashtext('calendar_confirm'));
  select landlord_id into v_landlord from public.listings where id = v_visit.listing_id;
  if not public.calendar_slot_free(v_landlord, p_date, p_hour) then
    raise exception 'Ce créneau n''est pas libre dans le calendrier Nestora ou celui du client. Choisis-en un autre.' using errcode = 'check_violation';
  end if;

  -- slot_start / slot_end change here: the validation trigger only watches preferred_dates and listing_id.
  update public.visit_requests set
    status = 'confirmed',
    confirmed_date = p_date,
    confirmed_at = now(),
    slot_start = make_time(p_hour, 0, 0),
    slot_end = make_time(p_hour + 1, 0, 0)
  where id = p_id;
end;
$$;

revoke execute on function public.confirm_visit_slot_core(uuid, date, int) from public, anon, authenticated;

-- Team (backoffice, staff session + permission).
create or replace function public.staff_confirm_visit_at(p_id uuid, p_date date, p_hour int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.staff_has_permission('visits.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform public.confirm_visit_slot_core(p_id, p_date, p_hour);
end;
$$;

revoke execute on function public.staff_confirm_visit_at(uuid, date, int) from public, anon;
grant execute on function public.staff_confirm_visit_at(uuid, date, int) to authenticated;

-- Client portal (called by the backoffice with the service role, after it checked the client session).
create or replace function public.landlord_confirm_visit(p_landlord_id uuid, p_id uuid, p_date date, p_hour int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.visit_requests v join public.listings l on l.id = v.listing_id
    where v.id = p_id and l.landlord_id = p_landlord_id
  ) then
    raise exception 'Cette demande ne concerne pas une de tes maisons.' using errcode = '42501';
  end if;
  perform public.confirm_visit_slot_core(p_id, p_date, p_hour);
end;
$$;

revoke execute on function public.landlord_confirm_visit(uuid, uuid, date, int) from public, anon, authenticated;
grant execute on function public.landlord_confirm_visit(uuid, uuid, date, int) to service_role;

notify pgrst, 'reload schema';
