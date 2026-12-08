-- Nestora · L'étudiant change la date et l'horaire de sa visite.
-- À appliquer après 202612070001_client_listing_requests.sql.
--
--   • Une visite en attente ou confirmée peut recevoir de nouvelles disponibilités (1 à 3 jours, mêmes règles
--     qu'une nouvelle demande : créneaux libres dans les 7 prochains jours, vérifiés par validate_visit_request).
--   • La demande repasse « Demandée » : le rendez-vous confirmé est libéré dans les calendriers Nestora et
--     du client, et l'équipe (ou le client) choisit à nouveau un créneau.
--   • Ce n'est pas une nouvelle visite : elle ne compte pas une deuxième fois dans les visites gratuites.

create or replace function public.student_reschedule_visit(p_id uuid, p_slots jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visit public.visit_requests;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select * into v_visit from public.visit_requests
  where id = p_id and student_id = auth.uid()
  for update;
  if not found or v_visit.status not in ('requested', 'slot_confirmation', 'confirmed') then
    raise exception 'Cette visite ne peut plus être modifiée.' using errcode = 'check_violation';
  end if;

  -- 1. Free the confirmed appointment first, so its slot counts as free again for the new proposals.
  update public.visit_requests set
    status = 'requested',
    confirmed_date = null,
    confirmed_at = null
  where id = p_id;

  -- 2. New proposals: checked by the validate_visit_request trigger (update of proposed_slots).
  update public.visit_requests set
    proposed_slots = p_slots,
    slot_start = (select (p."start")::time from jsonb_to_recordset(p_slots) as p("date" date, "start" text, "end" text) order by p."date" limit 1),
    slot_end = (select (p."end")::time from jsonb_to_recordset(p_slots) as p("date" date, "start" text, "end" text) order by p."date" limit 1),
    updated_at = now()
  where id = p_id;

  perform public.notify(v_visit.student_id, 'visit_requested', 'Nouvelles disponibilités envoyées',
    public.listing_title(v_visit.listing_id) || ' · nous choisissons la nouvelle date parmi tes disponibilités',
    '/mon-logement/visites/' || p_id, p_id);
end;
$$;

revoke execute on function public.student_reschedule_visit(uuid, jsonb) from public, anon;
grant execute on function public.student_reschedule_visit(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
