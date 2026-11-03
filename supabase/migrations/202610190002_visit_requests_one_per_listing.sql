-- Nestora · Demande de visite : un étudiant ne peut avoir qu'une seule demande active
-- (en attente ou confirmée) par logement. Les doublons déjà existants ne sont pas modifiés ;
-- l'étudiant peut annuler l'un d'eux depuis Mon logement.

create or replace function public.validate_visit_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tz constant text := 'Africa/Tunis';
  v_today date := (now() at time zone tz)::date;
  v_now time := (now() at time zone tz)::time;
  v_count integer;
  active_count integer;
begin
  if jsonb_typeof(new.proposed_slots) is distinct from 'array' then
    raise exception 'Choisis au moins un jour pour la visite.' using errcode = 'check_violation';
  end if;

  v_count := jsonb_array_length(new.proposed_slots);
  if v_count <> 3 then
    raise exception 'Choisis exactement 3 jours.' using errcode = 'check_violation';
  end if;

  if exists (select 1 from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time) where p."date" is null or p."start" is null or p."end" is null) then
    raise exception 'Choisis un créneau pour chaque jour.' using errcode = 'check_violation';
  end if;

  if (select count(distinct p."date") from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time)) <> v_count then
    raise exception 'Un seul créneau par jour.' using errcode = 'check_violation';
  end if;

  if exists (select 1 from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time) where p."date" < v_today or p."date" > v_today + 6) then
    raise exception 'Les dates doivent être dans les 7 prochains jours.' using errcode = 'check_violation';
  end if;

  if exists (select 1 from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time) where p."end" <= p."start") then
    raise exception 'Créneau invalide.' using errcode = 'check_violation';
  end if;

  if exists (select 1 from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time) where p."date" = v_today and p."start" <= v_now) then
    raise exception 'Un créneau d''aujourd''hui est déjà passé. Choisis-en un autre.' using errcode = 'check_violation';
  end if;

  if not exists (select 1 from public.listings where id = new.listing_id and status = 'published') then
    raise exception 'Ce logement n''est plus disponible.' using errcode = 'check_violation';
  end if;

  -- Normalised copy, sorted by date, plus the derived columns.
  select jsonb_agg(jsonb_build_object('date', p."date", 'start', to_char(p."start", 'HH24:MI'), 'end', to_char(p."end", 'HH24:MI')) order by p."date"),
         array_agg(p."date" order by p."date")
  into new.proposed_slots, new.preferred_dates
  from jsonb_to_recordset(new.proposed_slots) as p("date" date, "start" time, "end" time);

  if tg_op = 'INSERT' then
    -- Serialise one student's inserts so two quick submissions cannot both pass the checks below.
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
