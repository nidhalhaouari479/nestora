-- AlmaDwell · Mes visites, réservation après visite, Mon logement.
-- À appliquer après 202612080020_visit_alternatives_enum.sql (et après 202612070003_visit_outcome.sql).
--
-- Visites (back-office → étudiant) :
--   • « Proposer deux autres créneaux » : l'équipe propose 2 créneaux d'une heure libres (calendrier AlmaDwell
--     et calendrier du client). La demande passe « slot_confirmation » ; l'étudiant choisit l'un des deux
--     dans l'app (student_choose_visit_alternative) et la visite est confirmée.
--   • « Annuler la visite · motif » : le motif est enregistré (cancel_reason) et affiché à l'étudiant.
--     L'auteur et la date de chaque annulation sont enregistrés (cancelled_by / cancelled_at).
--   • « Valider la réservation transmise » : une fois le paiement de réservation rapproché, le dossier
--     passe « Contrat en préparation » (staff_validate_reservation).
-- Étudiant, après une visite effectuée (résultat vide ou « réfléchit ») :
--   • « Confirmer ma réservation » : formulaire de paiement (nom du payeur, montant ≥ 30 % du loyer,
--     preuve de virement) → dossier « Paiement en vérification » + paiement de réservation à vérifier
--     (student_book_after_visit).
--   • « Je ne souhaite plus réserver » : le résultat devient « declined » (student_decline_visit_booking).
-- student_my_housing() renvoie en plus : motif d'annulation, créneaux alternatifs, résultat de la visite,
-- réservation liée (dossier + paiement), loyer et dépôt de réservation, ville des options, etc.

-- ---------------------------------------------------------------------------
-- 1. Colonnes
-- ---------------------------------------------------------------------------
alter table public.visit_requests
  add column if not exists cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 300),
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references auth.users(id) on delete set null,
  add column if not exists alternative_slots jsonb,
  add column if not exists alternatives_at timestamptz,
  add column if not exists alternatives_by uuid references auth.users(id) on delete set null;

-- Options converted by a booking made after a visit.
alter table public.holds drop constraint if exists holds_closed_reason_check;
alter table public.holds add constraint holds_closed_reason_check
  check (closed_reason is null or closed_reason in ('released', 'expired', 'listing_rented', 'instant_booking', 'visit_booking'));

-- Who cancelled, and when (student, team or client).
create or replace function public.visit_requests_cancel_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    new.cancelled_at := coalesce(new.cancelled_at, now());
    new.cancelled_by := coalesce(new.cancelled_by, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists visit_requests_cancel_stamp on public.visit_requests;
create trigger visit_requests_cancel_stamp
before update of status on public.visit_requests
for each row execute function public.visit_requests_cancel_stamp();

-- Booking deposit after a visit: 30 % of the monthly rent shown to students, rounded up to the dinar.
create or replace function public.visit_booking_deposit_tnd(p_price integer)
returns integer
language sql
immutable
as $$
  select case when p_price is null or p_price <= 0 then null else ceil(p_price * 0.3)::integer end
$$;

-- ---------------------------------------------------------------------------
-- 2. Back-office : annuler avec un motif
-- ---------------------------------------------------------------------------
create or replace function public.staff_cancel_visit_reason(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visit public.visit_requests;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not public.staff_has_permission('visits.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_reason is null or length(v_reason) < 3 then
    raise exception 'Indique le motif de l''annulation : il sera affiché à l''étudiant.' using errcode = 'check_violation';
  end if;
  if length(v_reason) > 300 then
    raise exception 'Le motif est trop long (300 caractères maximum).' using errcode = 'check_violation';
  end if;

  select * into v_visit from public.visit_requests where id = p_id for update;
  if not found or v_visit.status not in ('requested', 'slot_confirmation', 'confirmed') then
    raise exception 'Cette demande ne peut plus être annulée.' using errcode = 'check_violation';
  end if;

  -- Sent before the update: the status trigger's generic notice (same type and visit) is then skipped.
  perform public.notify(v_visit.student_id, 'visit_cancelled', 'Visite annulée',
    public.listing_title(v_visit.listing_id) || ' · motif : ' || v_reason, '/mon-logement/visites/' || p_id, p_id);

  update public.visit_requests set
    status = 'cancelled',
    cancel_reason = v_reason,
    cancelled_at = now(),
    cancelled_by = auth.uid(),
    updated_at = now()
  where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Back-office : proposer deux autres créneaux
-- ---------------------------------------------------------------------------
-- p_slots = [{"date": "2026-12-14", "hour": 10}, {"date": "2026-12-16", "hour": 15}]
create or replace function public.staff_propose_visit_alternatives(p_id uuid, p_slots jsonb)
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
  v_slot record;
  v_slots jsonb := '[]'::jsonb;
  v_keys text[] := '{}';
begin
  if not public.staff_has_permission('visits.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_slots is null or jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) <> 2 then
    raise exception 'Propose exactement deux créneaux.' using errcode = 'check_violation';
  end if;

  select * into v_visit from public.visit_requests where id = p_id for update;
  if not found then
    raise exception 'Demande de visite introuvable.' using errcode = 'no_data_found';
  end if;
  if v_visit.status not in ('requested', 'slot_confirmation') then
    raise exception 'Cette demande n''est plus en attente.' using errcode = 'check_violation';
  end if;
  select landlord_id into v_landlord from public.listings where id = v_visit.listing_id;

  for v_slot in select * from jsonb_to_recordset(p_slots) as s("date" date, "hour" int) order by s."date", s."hour" loop
    if v_slot."date" is null or v_slot."hour" is null or v_slot."hour" < 8 or v_slot."hour" > 18 then
      raise exception 'Chaque créneau doit commencer entre 8h et 18h.' using errcode = 'check_violation';
    end if;
    if v_slot."date" < v_today or v_slot."date" > v_today + 30 or (v_slot."date" = v_today and v_slot."hour" <= v_now_hour) then
      raise exception 'Choisis des créneaux à venir (30 prochains jours).' using errcode = 'check_violation';
    end if;
    if (v_slot."date"::text || '|' || v_slot."hour") = any(v_keys) then
      raise exception 'Les deux créneaux doivent être différents.' using errcode = 'check_violation';
    end if;
    if not public.calendar_slot_free(v_landlord, v_slot."date", v_slot."hour") then
      raise exception 'Le créneau du % à %h n''est pas libre dans le calendrier AlmaDwell ou celui du client.',
        to_char(v_slot."date", 'DD/MM'), v_slot."hour" using errcode = 'check_violation';
    end if;
    v_keys := v_keys || (v_slot."date"::text || '|' || v_slot."hour");
    v_slots := v_slots || jsonb_build_object('date', v_slot."date", 'start', to_char(make_time(v_slot."hour", 0, 0), 'HH24:MI'),
      'end', to_char(make_time(v_slot."hour" + 1, 0, 0), 'HH24:MI'));
  end loop;

  update public.visit_requests set
    status = 'slot_confirmation',
    alternative_slots = v_slots,
    alternatives_at = now(),
    alternatives_by = auth.uid(),
    updated_at = now()
  where id = p_id;

  perform public.notify(v_visit.student_id, 'visit_alternatives', 'Deux autres créneaux proposés',
    public.listing_title(v_visit.listing_id) || ' · choisis le rendez-vous qui te convient', '/mon-logement/visites/' || p_id, p_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Étudiant : choisir l'un des deux créneaux proposés
-- ---------------------------------------------------------------------------
create or replace function public.student_choose_visit_alternative(p_id uuid, p_date date, p_start text)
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
  select * into v_visit from public.visit_requests where id = p_id and student_id = auth.uid();
  if not found or v_visit.status <> 'slot_confirmation' or v_visit.alternative_slots is null then
    raise exception 'Ces créneaux ne sont plus disponibles pour cette visite.' using errcode = 'check_violation';
  end if;
  if not exists (
    select 1 from jsonb_to_recordset(v_visit.alternative_slots) as s("date" date, "start" text)
    where s."date" = p_date and s."start" = p_start
  ) then
    raise exception 'Choisis l''un des deux créneaux proposés.' using errcode = 'check_violation';
  end if;
  -- Same checks as a confirmation by the team (slot still free, still in the future).
  perform public.confirm_visit_slot_core(p_id, p_date, split_part(p_start, ':', 1)::int);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Étudiant : « Je ne souhaite plus réserver »
-- ---------------------------------------------------------------------------
create or replace function public.student_decline_visit_booking(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  update public.visit_requests set
    outcome = 'declined',
    outcome_at = now(),
    outcome_by = auth.uid(),
    updated_at = now()
  where id = p_id and student_id = auth.uid() and status = 'completed' and coalesce(outcome, 'thinking') = 'thinking';
  if not found then
    raise exception 'Cette visite n''attend plus de décision.' using errcode = 'check_violation';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Étudiant : réserver après la visite (paiement de réservation + justificatif)
-- ---------------------------------------------------------------------------
create or replace function public.student_book_after_visit(p_id uuid, p_payer_name text, p_amount numeric, p_proof_path text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_visit public.visit_requests;
  v_listing public.listings;
  v_deposit integer;
  v_name text;
  v_case_id uuid;
  v_case_ref text;
  v_payment_id uuid := gen_random_uuid();
  v_payment_ref text;
  v_hold record;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select * into v_visit from public.visit_requests where id = p_id and student_id = v_user for update;
  if not found or v_visit.status <> 'completed' or coalesce(v_visit.outcome, 'thinking') <> 'thinking' then
    raise exception 'Cette visite ne permet plus de réserver.' using errcode = 'check_violation';
  end if;

  select * into v_listing from public.listings where id = v_visit.listing_id;
  if v_listing.id is null or v_listing.status <> 'published' then
    raise exception 'Ce logement n''est plus disponible.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.rental_cases
             where student_id = v_user and listing_id = v_listing.id and status not in ('closed', 'cancelled')) then
    raise exception 'Une réservation est déjà en cours pour ce logement.' using errcode = 'check_violation';
  end if;

  v_deposit := coalesce(public.visit_booking_deposit_tnd(v_listing.price_tnd), public.instant_booking_minimum_tnd());
  if length(trim(coalesce(p_payer_name, ''))) < 3 then
    raise exception 'Indiquez le nom complet du payeur.' using errcode = 'check_violation';
  end if;
  if p_amount is null or p_amount < v_deposit then
    raise exception 'Le montant requis est de % TND.', v_deposit using errcode = 'check_violation';
  end if;
  if p_proof_path is null or split_part(p_proof_path, '/', 1) <> v_user::text then
    raise exception 'Ajoutez un justificatif de paiement.' using errcode = 'check_violation';
  end if;

  select nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '') into v_name
  from public.student_profiles where user_id = v_user;
  v_name := coalesce(v_name, trim(p_payer_name));
  v_case_ref := 'DOS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  v_payment_ref := 'PAY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  -- rental_cases_require_identity (trigger) refuses the insert if the identity is not verified.
  insert into public.rental_cases (reference, listing_id, student_id, student_name, status, needs_action, is_complete)
  values (v_case_ref, v_listing.id, v_user, v_name, 'payment_review', true, false)
  returning id into v_case_id;

  -- Sent before the insert: the payment trigger's generic « Instant Booking » notice is then skipped.
  perform public.notify(v_user, 'booking_submitted', 'Réservation envoyée',
    v_listing.title || ' · ' || p_amount || ' TND déclarés · vérification en cours', '/mon-logement/visites/' || p_id, v_payment_id);

  insert into public.payments (id, reference, rental_case_id, amount_tnd, expected_tnd, status, kind, student_id, listing_id,
                               payer_name, proof_path, purpose)
  values (v_payment_id, v_payment_ref, v_case_id, p_amount, v_deposit, 'submitted', 'initial', v_user, v_listing.id,
          trim(p_payer_name), p_proof_path, 'Réservation après visite');

  update public.visit_requests set
    outcome = 'booked',
    outcome_amount_tnd = ceil(p_amount)::integer,
    outcome_case_id = v_case_id,
    outcome_at = now(),
    outcome_by = v_user,
    updated_at = now()
  where id = p_id;

  -- An active option on the same house is converted (it must not expire into a suspension).
  for v_hold in select id from public.holds where student_id = v_user and listing_id = v_listing.id and status = 'active' loop
    update public.holds set status = 'converted', closed_at = now(), closed_reason = 'visit_booking' where id = v_hold.id;
    update public.listings set hold_slots_available = least(hold_slots_available + 1, hold_slots_total) where id = v_listing.id;
  end loop;

  return jsonb_build_object('case_id', v_case_id, 'case_reference', v_case_ref, 'payment_reference', v_payment_ref);
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Back-office : valider la réservation transmise
-- ---------------------------------------------------------------------------
-- The booking payment must already be confirmed (rapproché) in « Paiements de réservation ».
create or replace function public.staff_validate_reservation(p_case uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.rental_cases;
begin
  if not public.staff_has_permission('payments.approve') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_case from public.rental_cases where id = p_case for update;
  if not found then
    raise exception 'Dossier introuvable.' using errcode = 'no_data_found';
  end if;
  if v_case.status not in ('open', 'payment_review') then
    raise exception 'Cette réservation a déjà été validée.' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.payments where rental_case_id = p_case and kind = 'initial' and status = 'reconciled') then
    raise exception 'Confirmez d''abord le paiement de réservation (rapprochement bancaire).' using errcode = 'check_violation';
  end if;
  if v_case.student_id is not null and not public.student_identity_ready(v_case.student_id) then
    raise exception 'L''identité de l''étudiant n''est pas encore vérifiée.' using errcode = 'check_violation';
  end if;

  update public.rental_cases set status = 'contract', needs_action = true, updated_at = now() where id = p_case;
  return jsonb_build_object('case_reference', v_case.reference);
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. « Mon logement » côté étudiant
-- ---------------------------------------------------------------------------
create or replace function public.student_my_housing()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'visits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'reference', v.reference, 'status', v.status,
        'proposed_slots', v.proposed_slots, 'confirmed_date', v.confirmed_date,
        'slot_start', to_char(v.slot_start, 'HH24:MI'), 'slot_end', to_char(v.slot_end, 'HH24:MI'),
        'created_at', v.created_at, 'confirmed_at', v.confirmed_at,
        'cancel_reason', case when v.status = 'cancelled' then v.cancel_reason end,
        'cancelled_at', v.cancelled_at,
        'cancelled_by_student', case when v.cancelled_by is null then null else v.cancelled_by = v.student_id end,
        'alternative_slots', case when v.status = 'slot_confirmation' then v.alternative_slots end,
        'outcome', v.outcome, 'outcome_at', v.outcome_at,
        'booking', case when c.id is null then null else jsonb_build_object(
          'case_id', c.id, 'case_reference', c.reference, 'case_status', c.status,
          'payment', (select jsonb_build_object(
              'reference', p.reference, 'status', p.status, 'review_status', p.review_status,
              'amount_tnd', p.amount_tnd, 'expected_tnd', p.expected_tnd, 'payer_name', p.payer_name,
              'proof_name', case when p.proof_path is null then null else regexp_replace(p.proof_path, '^.*/', '') end,
              'submitted_at', p.submitted_at, 'reconciled_at', p.reconciled_at)
            from public.payments p where p.rental_case_id = c.id and p.kind = 'initial'
            order by p.submitted_at desc limit 1)) end,
        'listing', jsonb_build_object(
          'slug', l.slug, 'title', l.title, 'neighborhood', l.neighborhood, 'city', l.city,
          'is_published', l.status = 'published',
          'price_tnd', l.price_tnd, 'deposit_tnd', public.visit_booking_deposit_tnd(l.price_tnd),
          'maps_url', case when v.status in ('confirmed', 'completed') then l.maps_url end,
          'photo', (select jsonb_build_object('url', ph.url, 'position', ph.position)
                    from public.listing_photos ph where ph.listing_id = l.id order by ph.sort_order limit 1))
      ) order by case when v.status in ('requested', 'slot_confirmation', 'confirmed') then 0 else 1 end, v.created_at desc)
      from public.visit_requests v
      join public.listings l on l.id = v.listing_id
      left join public.rental_cases c on c.id = v.outcome_case_id
      where v.student_id = v_user), '[]'::jsonb),

    'holds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id, 'status', h.status, 'expires_at', h.expires_at, 'created_at', h.created_at,
        'closed_at', h.closed_at, 'closed_reason', h.closed_reason,
        'listing', jsonb_build_object('slug', l.slug, 'title', l.title, 'neighborhood', l.neighborhood, 'city', l.city,
          'is_published', l.status = 'published', 'price_tnd', l.price_tnd,
          'photo', (select jsonb_build_object('url', ph.url, 'position', ph.position)
                    from public.listing_photos ph where ph.listing_id = l.id order by ph.sort_order limit 1))
      ) order by h.created_at desc)
      from public.holds h
      join public.listings l on l.id = h.listing_id
      where h.student_id = v_user), '[]'::jsonb),

    'cases', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'reference', c.reference, 'status', c.status, 'is_complete', c.is_complete,
        'created_at', c.created_at,
        'updated_at', c.updated_at,
        'hold_id', c.hold_id,
        'visit_id', (select v.id from public.visit_requests v where v.outcome_case_id = c.id limit 1),
        'payments', coalesce((
          select jsonb_agg(jsonb_build_object(
            'reference', p.reference, 'kind', p.kind, 'status', p.status, 'amount_tnd', p.amount_tnd,
            'review_status', p.review_status, 'expected_tnd', p.expected_tnd, 'purpose', p.purpose,
            'submitted_at', p.submitted_at, 'reconciled_at', p.reconciled_at
          ) order by p.submitted_at)
          from public.payments p where p.rental_case_id = c.id), '[]'::jsonb),
        'listing', case when l.id is null then null else jsonb_build_object('slug', l.slug, 'title', l.title,
          'neighborhood', l.neighborhood, 'city', l.city, 'is_published', l.status = 'published', 'price_tnd', l.price_tnd,
          'photo', (select jsonb_build_object('url', ph.url, 'position', ph.position)
                    from public.listing_photos ph where ph.listing_id = l.id order by ph.sort_order limit 1)) end
      ) order by c.created_at desc)
      from public.rental_cases c
      left join public.listings l on l.id = c.listing_id
      where c.student_id = v_user), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Droits
-- ---------------------------------------------------------------------------
revoke execute on function public.visit_requests_cancel_stamp() from public, anon, authenticated;
revoke execute on function public.staff_cancel_visit_reason(uuid, text) from public, anon;
revoke execute on function public.staff_propose_visit_alternatives(uuid, jsonb) from public, anon;
revoke execute on function public.student_choose_visit_alternative(uuid, date, text) from public, anon;
revoke execute on function public.student_decline_visit_booking(uuid) from public, anon;
revoke execute on function public.student_book_after_visit(uuid, text, numeric, text) from public, anon;
revoke execute on function public.staff_validate_reservation(uuid) from public, anon;
revoke execute on function public.student_my_housing() from public, anon;

grant execute on function public.staff_cancel_visit_reason(uuid, text) to authenticated;
grant execute on function public.staff_propose_visit_alternatives(uuid, jsonb) to authenticated;
grant execute on function public.student_choose_visit_alternative(uuid, date, text) to authenticated;
grant execute on function public.student_decline_visit_booking(uuid) to authenticated;
grant execute on function public.student_book_after_visit(uuid, text, numeric, text) to authenticated;
grant execute on function public.staff_validate_reservation(uuid) to authenticated;
grant execute on function public.student_my_housing() to authenticated;

notify pgrst, 'reload schema';
