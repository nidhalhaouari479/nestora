-- Nestora · Activité des demandes de visite d'une maison (écran « Demander une visite »).
-- À appliquer après 202611040001_visit_choice.sql.
--
-- Pour chaque jour des 7 prochains jours et chaque heure (8h → 18h), le nombre de demandes de visite
-- de cette maison :
--   * confirmées : status = 'confirmed' sur confirmed_date, à l'heure de slot_start ;
--   * en attente : status in ('requested', 'slot_confirmation'), chaque créneau proposé
--     (proposed_slots) compte sur son jour et son heure.
-- Seuls des compteurs sont renvoyés : aucune donnée sur les étudiants (la table reste protégée
-- par RLS, la fonction est security definer).

create or replace function public.listing_visit_activity(p_listing_id uuid)
returns table (day date, hour smallint, confirmed integer, pending integer)
language sql
stable
security definer
set search_path = public
as $$
  with clock as (
    select (now() at time zone 'Africa/Tunis')::date as today
  ),
  slots as (
    select v.confirmed_date as day, extract(hour from v.slot_start)::int as hour, 1 as confirmed, 0 as pending
      from public.visit_requests v
     where v.listing_id = p_listing_id
       and v.status = 'confirmed'
       and v.confirmed_date is not null
    union all
    select p."date", extract(hour from p."start")::int, 0, 1
      from public.visit_requests v,
           jsonb_to_recordset(v.proposed_slots) as p("date" date, "start" time, "end" time)
     where v.listing_id = p_listing_id
       and v.status in ('requested', 'slot_confirmation')
       and p."date" is not null and p."start" is not null
  )
  select s.day, s.hour::smallint, sum(s.confirmed)::int, sum(s.pending)::int
    from slots s, clock
   where s.day between clock.today and clock.today + 6
     and s.hour between 8 and 18
   group by s.day, s.hour
   order by 1, 2;
$$;

revoke execute on function public.listing_visit_activity(uuid) from public;
grant execute on function public.listing_visit_activity(uuid) to anon, authenticated;
