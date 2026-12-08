-- AlmaDwell · Parcours d'emménagement de l'étudiant (6 étapes) + suivi équipe.
-- À appliquer après 202612080001_almadwell_brand.sql (et 202611240001_contracts_history_move_in.sql).
--
-- Les 6 étapes vues par l'étudiant (Mon logement › Emménagement) :
--   01 Dépôt de réservation   : paiement initial (payments.kind = 'initial') vérifié par l'équipe.
--   02 Contrat de location    : l'équipe met une version du contrat à disposition (contract_version),
--                               l'étudiant la confirme ou demande des modifications, l'équipe valide.
--   03 Paiement du solde      : l'étudiant dépose le justificatif du solde (payments.kind = 'balance',
--                               loyer du bail − dépôt vérifié), rapproché dans « Paiements de réservation ».
--   04 Préparation de l'arrivée : l'équipe propose une date, l'étudiant l'accepte ou la refuse
--                               (avec une autre date possible), l'équipe confirme le rendez-vous unique.
--   05 Remise des clés        : le jour J, l'étudiant confirme avoir reçu les clés ; l'équipe clôture.
--   06 Emménagement terminé   : lease_move_ins.completed_at (le dossier passe en « move_in »).
--
-- Tout reste sur lease_move_ins (une ligne par bail étudiant). Les notifications à l'étudiant sont
-- créées par un trigger, quel que soit le chemin (backoffice, SQL). Aucun nouveau type de notification :
-- case_contract / case_move_in / booking_submitted sont réutilisés avec une référence par événement.

-- ---------------------------------------------------------------------------
-- 1. Schéma
-- ---------------------------------------------------------------------------
alter table public.lease_move_ins
  add column if not exists contract_version integer not null default 0 check (contract_version >= 0),
  add column if not exists contract_shared_at timestamptz,
  add column if not exists contract_decision text check (contract_decision in ('accepted', 'changes')),
  add column if not exists contract_decision_version integer,
  add column if not exists contract_decision_at timestamptz,
  add column if not exists contract_change_request text check (contract_change_request is null or length(contract_change_request) <= 2000),
  add column if not exists contract_approved_at timestamptz,
  add column if not exists correction_message text check (correction_message is null or length(correction_message) <= 1000),
  add column if not exists correction_at timestamptz,
  add column if not exists arrival_proposed_at timestamptz,
  add column if not exists arrival_decision text check (arrival_decision in ('accepted', 'rejected')),
  add column if not exists arrival_decision_at timestamptz,
  add column if not exists arrival_alternative date,
  add column if not exists arrival_note text check (arrival_note is null or length(arrival_note) <= 500),
  add column if not exists student_keys_received_at timestamptz;

-- Verified reservation deposit of a rental case (sum of the verified initial payments).
create or replace function public.move_in_initial_paid(p_case uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(coalesce(p.verified_amount_tnd, p.amount_tnd)), 0)
  from public.payments p
  where p.rental_case_id = p_case and p.kind = 'initial' and p.status = 'reconciled';
$$;

revoke execute on function public.move_in_initial_paid(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Lecture : les dossiers de l'étudiant connecté avec leur bail et leur emménagement
-- ---------------------------------------------------------------------------
create or replace function public.student_move_in()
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

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'case_id', c.id,
      'case_reference', c.reference,
      'case_status', c.status,
      'created_at', c.created_at,
      'listing', case when l.id is null then null else jsonb_build_object(
        'slug', l.slug, 'title', l.title, 'neighborhood', l.neighborhood, 'city', l.city, 'price_tnd', l.price_tnd,
        'photo', (select jsonb_build_object('url', ph.url, 'position', ph.position)
                  from public.listing_photos ph where ph.listing_id = l.id order by ph.sort_order limit 1)) end,
      'payments', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'reference', p.reference, 'kind', p.kind, 'status', p.status, 'review_status', p.review_status,
          'amount_tnd', p.amount_tnd, 'expected_tnd', p.expected_tnd, 'payer_name', p.payer_name,
          'submitted_at', p.submitted_at, 'reconciled_at', p.reconciled_at, 'proof_path', p.proof_path
        ) order by p.submitted_at)
        from public.payments p where p.rental_case_id = c.id), '[]'::jsonb),
      'lease', (
        select jsonb_build_object(
          'id', lc.id, 'reference', lc.reference, 'status', lc.status,
          'monthly_rent_tnd', lc.monthly_rent_tnd, 'deposit_tnd', lc.deposit_tnd,
          'start_date', lc.start_date, 'end_date', lc.end_date,
          'initial_paid_tnd', public.move_in_initial_paid(c.id),
          'balance_due_tnd', greatest(lc.monthly_rent_tnd - public.move_in_initial_paid(c.id), 0),
          'signed_document', case when m.completed_at is not null and lc.document_path is not null
            then jsonb_build_object('path', lc.document_path) end,
          'maps_url', case when m.confirmed_at is not null then l.maps_url end,
          'move_in', case when m.lease_contract_id is null then null else jsonb_build_object(
            'contract_version', m.contract_version,
            'contract_shared_at', m.contract_shared_at,
            'contract_document', case when m.contract_version > 0 then m.draft_documents -> (m.contract_version - 1) end,
            'contract_decision', m.contract_decision,
            'contract_decision_version', m.contract_decision_version,
            'contract_decision_at', m.contract_decision_at,
            'contract_change_request', m.contract_change_request,
            'contract_approved_at', m.contract_approved_at,
            'correction_message', m.correction_message,
            'correction_at', m.correction_at,
            'arrival_proposed_at', m.arrival_proposed_at,
            'appointment_date', case when m.arrival_proposed_at is not null or m.confirmed_at is not null then m.appointment_date end,
            'appointment_time', case when m.confirmed_at is not null then to_char(m.appointment_time, 'HH24:MI') end,
            'place', case when m.confirmed_at is not null then m.place end,
            'arrival_decision', m.arrival_decision,
            'arrival_decision_at', m.arrival_decision_at,
            'arrival_alternative', m.arrival_alternative,
            'arrival_note', m.arrival_note,
            'confirmed_at', m.confirmed_at,
            'student_keys_received_at', m.student_keys_received_at,
            'completed_at', m.completed_at,
            'keys_count', case when m.confirmed_at is not null then m.keys_count end,
            'condition_items', case when m.confirmed_at is not null then m.condition_items else '[]'::jsonb end,
            'equipment_items', case when m.confirmed_at is not null then m.equipment_items else '[]'::jsonb end
          ) end)
        from public.lease_contracts lc
        left join public.lease_move_ins m on m.lease_contract_id = lc.id
        where lc.rental_case_id = c.id and lc.status <> 'cancelled'
        order by lc.created_at desc
        limit 1)
    ) order by c.created_at desc)
    from public.rental_cases c
    left join public.listings l on l.id = c.listing_id
    where c.student_id = v_user and c.status <> 'cancelled'), '[]'::jsonb);
end;
$$;

-- The student's own lease + move-in row, locked for an update. Raises when it is not theirs.
create or replace function public.student_lease_move_in(p_lease uuid)
returns public.lease_move_ins
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.lease_move_ins;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select m.* into v_row
  from public.lease_move_ins m
  join public.lease_contracts lc on lc.id = m.lease_contract_id
  join public.rental_cases c on c.id = lc.rental_case_id
  where m.lease_contract_id = p_lease and c.student_id = auth.uid() and lc.status <> 'cancelled'
  for update of m;
  if not found then
    raise exception 'Dossier introuvable.' using errcode = 'check_violation';
  end if;
  if v_row.completed_at is not null then
    raise exception 'Ce dossier est finalisé.' using errcode = 'check_violation';
  end if;
  return v_row;
end;
$$;

revoke execute on function public.student_lease_move_in(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Étape 02 : confirmer la version du contrat ou demander des modifications
-- ---------------------------------------------------------------------------
create or replace function public.student_contract_decision(p_lease uuid, p_decision text, p_message text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.lease_move_ins := public.student_lease_move_in(p_lease);
  v_message text := trim(coalesce(p_message, ''));
begin
  if v_row.contract_version = 0 or v_row.contract_approved_at is not null or v_row.contract_decision is not null then
    raise exception 'Cette action n’est pas disponible à cette étape.' using errcode = 'check_violation';
  end if;
  if p_decision = 'accepted' then
    update public.lease_move_ins set contract_decision = 'accepted', contract_decision_version = contract_version,
      contract_decision_at = now(), contract_change_request = null
    where lease_contract_id = p_lease;
  elsif p_decision = 'changes' then
    if length(v_message) < 5 then
      raise exception 'Précisez les modifications souhaitées.' using errcode = 'check_violation';
    end if;
    update public.lease_move_ins set contract_decision = 'changes', contract_decision_version = contract_version,
      contract_decision_at = now(), contract_change_request = left(v_message, 2000)
    where lease_contract_id = p_lease;
  else
    raise exception 'Décision invalide.' using errcode = 'check_violation';
  end if;

  insert into public.contract_events (contract_kind, contract_id, message, actor_id, actor_name)
  values ('lease', p_lease,
    case when p_decision = 'accepted'
      then 'Étudiant : accord sur la version ' || v_row.contract_version || ' du contrat'
      else 'Étudiant : modifications demandées sur la version ' || v_row.contract_version || ' — ' || left(v_message, 300) end,
    auth.uid(), 'Étudiant');
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Étape 03 : justificatif du solde (loyer du bail − dépôt vérifié)
-- ---------------------------------------------------------------------------
create or replace function public.student_submit_balance(p_lease uuid, p_payer_name text, p_amount numeric, p_proof_path text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_row public.lease_move_ins := public.student_lease_move_in(p_lease);
  v_lease public.lease_contracts;
  v_due numeric;
  v_id uuid;
  v_ref text;
begin
  select * into v_lease from public.lease_contracts where id = p_lease;
  if v_row.contract_approved_at is null then
    raise exception 'Le contrat doit être validé avant le paiement du solde.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.payments p where p.rental_case_id = v_lease.rental_case_id and p.kind = 'balance' and p.status in ('submitted', 'reconciled')) then
    raise exception 'Un justificatif du solde est déjà enregistré.' using errcode = 'check_violation';
  end if;
  v_due := greatest(v_lease.monthly_rent_tnd - public.move_in_initial_paid(v_lease.rental_case_id), 0);
  if v_due <= 0 then
    raise exception 'Aucun solde n’est à régler pour ce dossier.' using errcode = 'check_violation';
  end if;
  if length(trim(coalesce(p_payer_name, ''))) < 2 then
    raise exception 'Indiquez le nom complet du payeur.' using errcode = 'check_violation';
  end if;
  if p_amount is null or p_amount < v_due then
    raise exception 'Le montant requis est de % TND.', v_due using errcode = 'check_violation';
  end if;
  if p_proof_path is null or split_part(p_proof_path, '/', 1) <> v_user::text then
    raise exception 'Ajoutez un justificatif.' using errcode = 'check_violation';
  end if;

  v_ref := 'PAY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  insert into public.payments (reference, rental_case_id, amount_tnd, status, kind, student_id, listing_id, payer_name, proof_path, expected_tnd, purpose)
  values (v_ref, v_lease.rental_case_id, round(p_amount, 2), 'submitted', 'balance', v_user, v_lease.listing_id, trim(p_payer_name), p_proof_path, v_due, 'Solde du premier mois')
  returning id into v_id;

  perform public.notify(v_user, 'booking_submitted', 'Solde transmis',
    round(p_amount, 2) || ' TND déclarés · référence ' || v_ref || ' · vérification en cours', '/mon-logement/emmenagement/etape/3', v_id);
  insert into public.contract_events (contract_kind, contract_id, message, actor_id, actor_name)
  values ('lease', p_lease, 'Étudiant : justificatif du solde transmis (' || round(p_amount, 2) || ' TND · ' || v_ref || ')', v_user, 'Étudiant');

  return jsonb_build_object('payment_id', v_id, 'payment_reference', v_ref);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Étape 04 : accepter ou refuser la date proposée (refus : autre date et message facultatifs)
-- ---------------------------------------------------------------------------
create or replace function public.student_arrival_decision(p_lease uuid, p_decision text, p_alternative date default null, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.lease_move_ins := public.student_lease_move_in(p_lease);
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
begin
  if v_row.arrival_proposed_at is null or v_row.confirmed_at is not null or v_row.arrival_decision is not null then
    raise exception 'Cette action n’est pas disponible à cette étape.' using errcode = 'check_violation';
  end if;
  if p_decision = 'accepted' then
    update public.lease_move_ins set arrival_decision = 'accepted', arrival_decision_at = now(), student_agreed = true,
      arrival_alternative = null, arrival_note = null
    where lease_contract_id = p_lease;
  elsif p_decision = 'rejected' then
    if p_alternative is not null and (p_alternative <= v_today or p_alternative = v_row.appointment_date) then
      raise exception 'Choisissez une date future, différente de celle proposée.' using errcode = 'check_violation';
    end if;
    update public.lease_move_ins set arrival_decision = 'rejected', arrival_decision_at = now(), student_agreed = false,
      arrival_alternative = p_alternative, arrival_note = v_note
    where lease_contract_id = p_lease;
  else
    raise exception 'Décision invalide.' using errcode = 'check_violation';
  end if;

  insert into public.contract_events (contract_kind, contract_id, message, actor_id, actor_name)
  values ('lease', p_lease,
    case when p_decision = 'accepted'
      then 'Étudiant : date d’arrivée acceptée' || coalesce(' (' || public.fr_day(v_row.appointment_date) || ')', '')
      else 'Étudiant : date d’arrivée refusée' || coalesce(' · autre date souhaitée : ' || public.fr_day(p_alternative), '') || coalesce(' · ' || v_note, '') end,
    auth.uid(), 'Étudiant');
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Étape 05 : le jour de l'arrivée, l'étudiant confirme avoir reçu les clés
-- ---------------------------------------------------------------------------
create or replace function public.student_confirm_keys(p_lease uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.lease_move_ins := public.student_lease_move_in(p_lease);
begin
  if v_row.confirmed_at is null or v_row.appointment_date is null
     or v_row.appointment_date > (now() at time zone 'Africa/Tunis')::date then
    raise exception 'La confirmation est disponible le jour de votre arrivée.' using errcode = 'check_violation';
  end if;
  if v_row.student_keys_received_at is not null then
    return;
  end if;
  update public.lease_move_ins set student_keys_received_at = now(), student_inspection_ack = true
  where lease_contract_id = p_lease;
  insert into public.contract_events (contract_kind, contract_id, message, actor_id, actor_name)
  values ('lease', p_lease, 'Étudiant : état des lieux vérifié et réception des clés déclarée', auth.uid(), 'Étudiant');
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Notifications à l'étudiant + dossier « move_in » à la clôture
-- ---------------------------------------------------------------------------
create or replace function public.notify_move_in_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lease public.lease_contracts;
  v_title text;
  v_key text := new.lease_contract_id::text;
begin
  select * into v_lease from public.lease_contracts where id = new.lease_contract_id;
  if v_lease.student_id is null then
    return new;
  end if;
  v_title := public.listing_title(v_lease.listing_id);

  if new.contract_version > coalesce(old.contract_version, 0) then
    perform public.notify(v_lease.student_id, 'case_contract', 'Votre contrat est prêt à relire',
      v_title || ' · version ' || new.contract_version || ' à consulter et confirmer', '/mon-logement/emmenagement/etape/2',
      md5(v_key || ':contract:' || new.contract_version)::uuid);
  end if;
  if new.correction_at is not null and new.correction_at is distinct from old.correction_at then
    perform public.notify(v_lease.student_id, 'case_contract', 'Correction demandée',
      left(coalesce(new.correction_message, 'Un élément de votre dossier nécessite une correction.'), 300), '/mon-logement/emmenagement/etape/2',
      md5(v_key || ':correction:' || new.correction_at::text)::uuid);
  end if;
  if new.contract_approved_at is not null and old.contract_approved_at is null then
    perform public.notify(v_lease.student_id, 'case_contract', 'Contrat validé',
      v_title || ' · le paiement du solde est maintenant disponible', '/mon-logement/emmenagement/etape/3',
      md5(v_key || ':approved')::uuid);
  end if;
  if new.arrival_proposed_at is not null and new.arrival_proposed_at is distinct from old.arrival_proposed_at and new.appointment_date is not null then
    perform public.notify(v_lease.student_id, 'case_move_in', 'Date d’arrivée proposée',
      public.fr_day(new.appointment_date) || ' · confirmez ou refusez la date proposée', '/mon-logement/emmenagement/etape/4',
      md5(v_key || ':arrival:' || new.arrival_proposed_at::text)::uuid);
  end if;
  if new.confirmed_at is not null and new.confirmed_at is distinct from old.confirmed_at and new.appointment_date is not null then
    perform public.notify(v_lease.student_id, 'case_move_in', 'Arrivée confirmée',
      public.fr_day(new.appointment_date) || coalesce(' à ' || to_char(new.appointment_time, 'HH24:MI'), '') || ' · signature et remise des clés',
      '/mon-logement/emmenagement/etape/5', md5(v_key || ':confirmed:' || new.confirmed_at::text)::uuid);
  end if;
  -- Closing: the rental case reaches « Emménagement » (its own trigger notifies the student).
  if new.completed_at is not null and old.completed_at is null and v_lease.rental_case_id is not null then
    update public.rental_cases set status = 'move_in', needs_action = false
    where id = v_lease.rental_case_id and status in ('open', 'payment_review', 'contract');
  end if;
  return new;
end;
$$;

drop trigger if exists lease_move_ins_notify on public.lease_move_ins;
create trigger lease_move_ins_notify
after update on public.lease_move_ins
for each row execute function public.notify_move_in_change();

-- ---------------------------------------------------------------------------
-- 8. Documents : l'étudiant lit la version du contrat mise à disposition et le contrat signé final
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    execute 'drop policy if exists "Students read own lease documents" on storage.objects';
    execute $p$create policy "Students read own lease documents" on storage.objects
      for select to authenticated
      using (bucket_id = 'contract-documents' and exists (
        select 1
        from public.lease_contracts lc
        join public.rental_cases c on c.id = lc.rental_case_id
        left join public.lease_move_ins m on m.lease_contract_id = lc.id
        where c.student_id = auth.uid() and lc.status <> 'cancelled' and (
          (m.completed_at is not null and lc.document_path = objects.name)
          or (m.contract_version > 0 and m.draft_documents -> (m.contract_version - 1) ->> 'path' = objects.name))))$p$;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Droits
-- ---------------------------------------------------------------------------
revoke execute on function public.student_move_in() from public, anon;
revoke execute on function public.student_contract_decision(uuid, text, text) from public, anon;
revoke execute on function public.student_submit_balance(uuid, text, numeric, text) from public, anon;
revoke execute on function public.student_arrival_decision(uuid, text, date, text) from public, anon;
revoke execute on function public.student_confirm_keys(uuid) from public, anon;

grant execute on function public.student_move_in() to authenticated;
grant execute on function public.student_contract_decision(uuid, text, text) to authenticated;
grant execute on function public.student_submit_balance(uuid, text, numeric, text) to authenticated;
grant execute on function public.student_arrival_decision(uuid, text, date, text) to authenticated;
grant execute on function public.student_confirm_keys(uuid) to authenticated;

notify pgrst, 'reload schema';
