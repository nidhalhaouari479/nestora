-- AlmaDwell · Mon loyer : suivi mensuel du loyer par l'étudiant + démarches traitées par l'équipe.
-- À appliquer après 202612080040_rent_notification_types.sql (et après 202611250006_client_commission.sql).
--
-- S'appuie sur l'existant :
--   • lease_contracts     : bail de l'étudiant (student_id, monthly_rent_tnd, rent_due_day, collected_by)
--                           collected_by = 'delegated' → AlmaDwell collecte (mandat) ;
--                                          'direct'    → le propriétaire autorisé collecte lui-même.
--   • landlord_statements : une ligne par bail et par mois (échéance due_date, montant rent_tnd).
--   • rent_payments       : paiements enregistrés sur la ligne (verified / reported). Seule l'équipe
--                           en crée ; une démarche de l'étudiant ne vaut jamais paiement confirmé.
--
-- Nouveau :
--   • rent_submissions     : démarches de paiement de l'étudiant pour un mois :
--                            ready      = espèces prêtes pour la collecte (aucun paiement confirmé)
--                            submitted  = justificatif transmis (virement ou reçu espèces), en vérification
--                            validated  = validé par l'équipe → un rent_payments est créé (rent_payment_id)
--                            correction = justificatif à corriger (correction_note), l'étudiant renvoie
--                            cancelled  = abandonnée
--                            + déclaration du collecteur (collector_declared_*), qui ne valide rien.
--   • rent_delay_requests  : une demande par mois : délai (date entre J+1 et J+5) ou retard signalé.
--                            pending → approved (nouvelle échéance = requested_date) / rejected ;
--                            reported = retard signalé (échéance inchangée).
--   • RPC étudiant : student_rent_overview(), student_submit_rent_payment(), student_rent_cash_ready(),
--                    student_request_rent_delay().
--   • RPC équipe   : staff_rent_open_next_month() (« Passer au mois suivant » après validation).
--     Les autres décisions (valider, demander une correction, déclaration du collecteur, accorder /
--     refuser un délai) sont écrites par le serveur du backoffice (clé de service) après contrôle
--     de la permission landlord_finance.manage, comme les autres opérations financières.
--   • Notifications étudiant par triggers, quel que soit le chemin d'écriture.

-- ---------------------------------------------------------------------------
-- 0. Utilitaires
-- ---------------------------------------------------------------------------
-- "Mars 2028".
create or replace function public.rent_month_label(p_month date)
returns text language sql immutable as $$
  select (array['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'])[extract(month from p_month)::int]
    || ' ' || extract(year from p_month)::int;
$$;

create or replace function public.rent_collector_label(p_mode public.landlord_mode)
returns text language sql immutable as $$
  select case when p_mode = 'direct' then 'votre propriétaire autorisé' else 'AlmaDwell' end;
$$;

-- Creates (if missing) the monthly line of one active lease, with the same amounts as
-- staff_generate_landlord_statements (202611250006). Returns the line id, null when the lease does
-- not cover that month. Internal: called by the RPCs below only.
create or replace function public.rent_ensure_statement(p_lease uuid, p_month date)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_id uuid;
begin
  select id into v_id from public.landlord_statements where lease_contract_id = p_lease and month = v_month;
  if v_id is not null then
    return v_id;
  end if;

  insert into public.landlord_statements
    (landlord_id, lease_contract_id, month, management_mode, rent_tnd, commission_rate, commission_tnd, net_to_landlord_tnd,
     client_commission_rate, client_commission_tnd, due_date, created_by)
  select l.landlord_id, l.id, v_month, l.collected_by, l.monthly_rent_tnd,
         round((l.monthly_rent_tnd - l.owner_rent_tnd) * 100.0 / l.owner_rent_tnd, 2),
         (l.monthly_rent_tnd - l.owner_rent_tnd) + c.retained,
         l.owner_rent_tnd - c.retained,
         l.client_commission_pct,
         c.retained,
         v_month + (least(l.rent_due_day, extract(day from v_end)::int) - 1),
         auth.uid()
  from public.lease_contracts l
  cross join lateral (select round(l.owner_rent_tnd * l.client_commission_pct / 100.0, 2) as retained) c
  where l.id = p_lease
    and l.status = 'active'
    and l.start_date <= v_end and l.end_date >= v_month
  on conflict (lease_contract_id, month) do nothing;

  select id into v_id from public.landlord_statements where lease_contract_id = p_lease and month = v_month;
  return v_id;
end;
$$;

revoke execute on function public.rent_ensure_statement(uuid, date) from public, anon, authenticated;

-- Amount already recorded on a line (verified + reported).
create or replace function public.rent_paid_tnd(p_statement uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_tnd), 0) from public.rent_payments where statement_id = p_statement;
$$;

revoke execute on function public.rent_paid_tnd(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Démarches de paiement de l'étudiant
-- ---------------------------------------------------------------------------
create table if not exists public.rent_submissions (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default 'LOY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  statement_id uuid not null references public.landlord_statements(id) on delete cascade,
  lease_contract_id uuid not null references public.lease_contracts(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  method text not null check (method in ('bank', 'cash')),
  status text not null default 'submitted' check (status in ('ready', 'submitted', 'validated', 'correction', 'cancelled')),
  payer_name text check (payer_name is null or length(payer_name) <= 120),
  amount_tnd numeric(12,2) check (amount_tnd is null or amount_tnd > 0),
  paid_on date,
  proof_path text check (proof_path is null or length(proof_path) <= 300),
  proof_name text check (proof_name is null or length(proof_name) <= 200),
  submitted_at timestamptz,
  correction_note text check (correction_note is null or length(correction_note) <= 600),
  collector_declared_at timestamptz,
  collector_declared_by_name text,
  collector_note text check (collector_note is null or length(collector_note) <= 600),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_by_name text,
  reviewed_at timestamptz,
  rent_payment_id uuid references public.rent_payments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A transmitted proof always carries its amount, date and file. (A cash « ready » démarche can be closed as
  -- validated without a proof when the team records the collected rent directly.)
  check (status <> 'submitted' or (amount_tnd is not null and paid_on is not null and proof_path is not null))
);

-- One open démarche (ready / submitted) per month line.
create unique index if not exists rent_submissions_one_open on public.rent_submissions (statement_id) where status in ('ready', 'submitted');
create index if not exists rent_submissions_statement_idx on public.rent_submissions (statement_id, created_at desc);
create index if not exists rent_submissions_student_idx on public.rent_submissions (student_id, created_at desc);
create index if not exists rent_submissions_status_idx on public.rent_submissions (status) where status in ('ready', 'submitted');

drop trigger if exists rent_submissions_set_updated_at on public.rent_submissions;
create trigger rent_submissions_set_updated_at before update on public.rent_submissions
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Délais et retards signalés (une demande par mois)
-- ---------------------------------------------------------------------------
create table if not exists public.rent_delay_requests (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null unique references public.landlord_statements(id) on delete cascade,
  lease_contract_id uuid not null references public.lease_contracts(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('request', 'report')),
  original_due_date date not null,
  requested_date date,
  reason text not null check (length(trim(reason)) between 3 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'reported')),
  decision_note text check (decision_note is null or length(decision_note) <= 600),
  decided_by uuid references auth.users(id) on delete set null,
  decided_by_name text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'request') = (requested_date is not null)),
  check (kind = 'request' or status = 'reported')
);

create index if not exists rent_delay_requests_student_idx on public.rent_delay_requests (student_id, created_at desc);
create index if not exists rent_delay_requests_pending_idx on public.rent_delay_requests (status) where status = 'pending';

drop trigger if exists rent_delay_requests_set_updated_at on public.rent_delay_requests;
create trigger rent_delay_requests_set_updated_at before update on public.rent_delay_requests
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. RLS : l'étudiant lit ses lignes ; l'équipe finances lit tout. Écritures : RPC ou serveur.
-- ---------------------------------------------------------------------------
alter table public.rent_submissions enable row level security;
alter table public.rent_delay_requests enable row level security;

drop policy if exists "Students read own rent submissions" on public.rent_submissions;
create policy "Students read own rent submissions" on public.rent_submissions
for select to authenticated using (student_id = auth.uid());
drop policy if exists "Staff read rent submissions" on public.rent_submissions;
create policy "Staff read rent submissions" on public.rent_submissions
for select to authenticated using (public.staff_has_permission('landlord_finance.manage'));

drop policy if exists "Students read own rent delays" on public.rent_delay_requests;
create policy "Students read own rent delays" on public.rent_delay_requests
for select to authenticated using (student_id = auth.uid());
drop policy if exists "Staff read rent delays" on public.rent_delay_requests;
create policy "Staff read rent delays" on public.rent_delay_requests
for select to authenticated using (public.staff_has_permission('landlord_finance.manage'));

-- ---------------------------------------------------------------------------
-- 4. Lecture étudiant : bail actif, lignes mensuelles, paiements, démarches, délais
-- ---------------------------------------------------------------------------
create or replace function public.student_rent_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_lease public.lease_contracts%rowtype;
  v_bank jsonb;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select * into v_lease from public.lease_contracts
  where student_id = v_user and status = 'active'
  order by start_date desc limit 1;

  if v_lease.id is null then
    return jsonb_build_object('today', v_today, 'lease', null, 'lines', '[]'::jsonb);
  end if;

  -- Where to send a bank transfer: AlmaDwell (mandat) or the authorised owner (direct).
  if v_lease.collected_by = 'direct' then
    select jsonb_build_object('name', coalesce(d.bank_name, ''), 'rib', coalesce(d.rib, '')) into v_bank
    from public.landlords d where d.id = v_lease.landlord_id;
  else
    select jsonb_build_object('name', s.company_bank_name, 'rib', s.company_rib) into v_bank
    from public.app_settings s limit 1;
  end if;

  return jsonb_build_object(
    'today', v_today,
    'lease', (
      select jsonb_build_object(
        'id', v_lease.id, 'reference', v_lease.reference, 'monthly_rent_tnd', v_lease.monthly_rent_tnd,
        'rent_due_day', v_lease.rent_due_day, 'start_date', v_lease.start_date, 'end_date', v_lease.end_date,
        'collected_by', v_lease.collected_by,
        'bank', coalesce(v_bank, jsonb_build_object('name', '', 'rib', '')),
        'listing', jsonb_build_object(
          'slug', l.slug, 'title', l.title, 'neighborhood', l.neighborhood, 'city', l.city,
          'photo', (select jsonb_build_object('url', p.url, 'position', p.position)
                    from public.listing_photos p where p.listing_id = l.id order by p.sort_order limit 1)))
      from public.listings l where l.id = v_lease.listing_id),
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id,
        'month', st.month,
        'due_date', coalesce(st.due_date, st.month + 4),
        'rent_tnd', st.rent_tnd,
        'paid_tnd', public.rent_paid_tnd(st.id),
        'payments', coalesce((
          select jsonb_agg(jsonb_build_object('amount_tnd', rp.amount_tnd, 'paid_on', rp.paid_on, 'kind', rp.kind,
                                              'verified_at', rp.verified_at, 'created_at', rp.created_at) order by rp.paid_on)
          from public.rent_payments rp where rp.statement_id = st.id), '[]'::jsonb),
        'submissions', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', s.id, 'reference', s.reference, 'method', s.method, 'status', s.status, 'payer_name', s.payer_name,
            'amount_tnd', s.amount_tnd, 'paid_on', s.paid_on, 'proof_path', s.proof_path, 'proof_name', s.proof_name,
            'submitted_at', s.submitted_at, 'correction_note', s.correction_note,
            'collector_declared_at', s.collector_declared_at, 'reviewed_at', s.reviewed_at, 'created_at', s.created_at)
            order by s.created_at desc)
          from public.rent_submissions s where s.statement_id = st.id and s.status <> 'cancelled'), '[]'::jsonb),
        'delay', (
          select jsonb_build_object('id', d.id, 'kind', d.kind, 'status', d.status, 'requested_date', d.requested_date,
                                    'original_due_date', d.original_due_date, 'reason', d.reason, 'decision_note', d.decision_note,
                                    'created_at', d.created_at, 'decided_at', d.decided_at)
          from public.rent_delay_requests d where d.statement_id = st.id)
      ) order by st.month desc)
      from public.landlord_statements st where st.lease_contract_id = v_lease.id), '[]'::jsonb)
  );
end;
$$;

-- Common checks of the student write RPCs: returns the line of p_month for the student's active
-- lease (created if missing), after checking the month is open for payment.
create or replace function public.rent_student_line(p_lease uuid, p_month date)
returns public.landlord_statements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_month date := date_trunc('month', p_month)::date;
  v_lease public.lease_contracts%rowtype;
  v_line public.landlord_statements%rowtype;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into v_lease from public.lease_contracts where id = p_lease and student_id = v_user and status = 'active';
  if v_lease.id is null then
    raise exception 'no_active_lease' using errcode = 'P0001';
  end if;
  -- Open months: within the lease, up to next month.
  if v_month < date_trunc('month', v_lease.start_date)::date
     or v_month > date_trunc('month', v_lease.end_date)::date
     or v_month > (date_trunc('month', v_today) + interval '1 month')::date then
    raise exception 'month_not_open' using errcode = 'P0001';
  end if;
  v_id := public.rent_ensure_statement(v_lease.id, v_month);
  if v_id is null then
    raise exception 'month_not_open' using errcode = 'P0001';
  end if;
  select * into v_line from public.landlord_statements where id = v_id;
  if public.rent_paid_tnd(v_line.id) >= v_line.rent_tnd - 0.001 then
    raise exception 'already_paid' using errcode = 'P0001';
  end if;
  return v_line;
end;
$$;

revoke execute on function public.rent_student_line(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Écritures étudiant
-- ---------------------------------------------------------------------------
-- Bank transfer proof or cash receipt. The file is first uploaded by the student to the private
-- bucket payment-proofs under "<user id>/rent/…". Never confirms a payment.
create or replace function public.student_submit_rent_payment(
  p_lease uuid, p_month date, p_method text, p_payer_name text, p_amount numeric, p_paid_on date, p_proof_path text, p_proof_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_line public.landlord_statements%rowtype;
  v_remaining numeric;
  v_open public.rent_submissions%rowtype;
  v_row public.rent_submissions%rowtype;
begin
  v_line := public.rent_student_line(p_lease, p_month);
  if p_method not in ('bank', 'cash') then
    raise exception 'invalid_method' using errcode = 'P0001';
  end if;
  if p_method = 'bank' and length(trim(coalesce(p_payer_name, ''))) < 2 then
    raise exception 'payer_name_required' using errcode = 'P0001';
  end if;
  v_remaining := v_line.rent_tnd - public.rent_paid_tnd(v_line.id);
  if p_amount is null or abs(p_amount - v_remaining) > 0.0005 then
    raise exception 'amount_mismatch' using errcode = 'P0001', detail = v_remaining::text;
  end if;
  if p_paid_on is null or p_paid_on > v_today or p_paid_on < v_line.month - 62 then
    raise exception 'invalid_date' using errcode = 'P0001';
  end if;
  if p_proof_path is null or split_part(p_proof_path, '/', 1) <> v_user::text then
    raise exception 'proof_required' using errcode = 'P0001';
  end if;

  select * into v_open from public.rent_submissions where statement_id = v_line.id and status in ('ready', 'submitted');
  if v_open.id is not null and v_open.status = 'submitted' then
    raise exception 'already_submitted' using errcode = 'P0001';
  end if;

  if v_open.id is not null then
    -- Cash ready for collection → the student now declares the payment with the receipt.
    update public.rent_submissions set
      method = p_method, status = 'submitted', payer_name = nullif(trim(coalesce(p_payer_name, '')), ''),
      amount_tnd = p_amount, paid_on = p_paid_on, proof_path = p_proof_path, proof_name = left(p_proof_name, 200),
      submitted_at = now(), correction_note = null
    where id = v_open.id
    returning * into v_row;
  else
    insert into public.rent_submissions
      (statement_id, lease_contract_id, student_id, method, status, payer_name, amount_tnd, paid_on, proof_path, proof_name, submitted_at)
    values
      (v_line.id, v_line.lease_contract_id, v_user, p_method, 'submitted', nullif(trim(coalesce(p_payer_name, '')), ''),
       p_amount, p_paid_on, p_proof_path, left(p_proof_name, 200), now())
    returning * into v_row;
  end if;

  insert into public.finance_events (entity_kind, entity_id, action, note, actor_id, actor_name)
  values ('statement', v_line.id, 'Justificatif transmis par l''étudiant',
          case when p_method = 'bank' then 'Virement' else 'Espèces' end || ' · ' || p_amount || ' TND · ' || p_paid_on || ' · ' || v_row.reference,
          v_user, 'Étudiant');

  return jsonb_build_object('id', v_row.id, 'reference', v_row.reference, 'statement_id', v_line.id);
end;
$$;

-- Cash: the rent is ready to be handed to the collector. Never confirms a payment.
create or replace function public.student_rent_cash_ready(p_lease uuid, p_month date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_line public.landlord_statements%rowtype;
  v_row public.rent_submissions%rowtype;
begin
  v_line := public.rent_student_line(p_lease, p_month);
  if exists (select 1 from public.rent_submissions where statement_id = v_line.id and status in ('ready', 'submitted')) then
    raise exception 'already_submitted' using errcode = 'P0001';
  end if;
  insert into public.rent_submissions (statement_id, lease_contract_id, student_id, method, status)
  values (v_line.id, v_line.lease_contract_id, v_user, 'cash', 'ready')
  returning * into v_row;

  insert into public.finance_events (entity_kind, entity_id, action, note, actor_id, actor_name)
  values ('statement', v_line.id, 'Espèces prêtes pour la collecte', v_row.reference || ' · déclaration non validante', v_user, 'Étudiant');

  return jsonb_build_object('id', v_row.id, 'reference', v_row.reference, 'statement_id', v_line.id);
end;
$$;

-- Delay request (new date between due + 1 and due + 5 days, not in the past) or late payment report.
create or replace function public.student_request_rent_delay(p_lease uuid, p_month date, p_kind text, p_date date, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Africa/Tunis')::date;
  v_line public.landlord_statements%rowtype;
  v_due date;
  v_row public.rent_delay_requests%rowtype;
begin
  v_line := public.rent_student_line(p_lease, p_month);
  v_due := coalesce(v_line.due_date, v_line.month + 4);
  if exists (select 1 from public.rent_delay_requests where statement_id = v_line.id) then
    raise exception 'delay_exists' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.rent_submissions where statement_id = v_line.id and status = 'submitted') then
    raise exception 'already_submitted' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if p_kind = 'request' then
    if p_date is null or p_date < v_due + 1 or p_date > v_due + 5 or p_date < v_today then
      raise exception 'invalid_date' using errcode = 'P0001';
    end if;
  elsif p_kind <> 'report' then
    raise exception 'invalid_kind' using errcode = 'P0001';
  end if;

  insert into public.rent_delay_requests
    (statement_id, lease_contract_id, student_id, kind, original_due_date, requested_date, reason, status)
  values
    (v_line.id, v_line.lease_contract_id, v_user, p_kind, v_due, case when p_kind = 'request' then p_date end,
     left(trim(p_reason), 500), case when p_kind = 'request' then 'pending' else 'reported' end)
  returning * into v_row;

  insert into public.finance_events (entity_kind, entity_id, action, note, actor_id, actor_name)
  values ('statement', v_line.id, case when p_kind = 'request' then 'Délai demandé par l''étudiant' else 'Retard signalé par l''étudiant' end,
          coalesce('Date souhaitée ' || p_date || ' · ', '') || left(trim(p_reason), 300), v_user, 'Étudiant');

  return jsonb_build_object('id', v_row.id, 'status', v_row.status, 'statement_id', v_line.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Équipe : ouvrir le mois suivant d'un bail dont le mois est réglé
-- ---------------------------------------------------------------------------
create or replace function public.staff_rent_open_next_month(p_statement uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line public.landlord_statements%rowtype;
  v_id uuid;
begin
  if not public.staff_has_permission('landlord_finance.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_line from public.landlord_statements where id = p_statement;
  if v_line.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if public.rent_paid_tnd(v_line.id) < v_line.rent_tnd - 0.001 then
    raise exception 'not_paid' using errcode = 'P0001';
  end if;
  v_id := public.rent_ensure_statement(v_line.lease_contract_id, (v_line.month + interval '1 month')::date);
  if v_id is null then
    raise exception 'lease_ended' using errcode = 'P0001';
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Notifications étudiant
-- ---------------------------------------------------------------------------
create or replace function public.notify_rent_submission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_month date;
  v_mode public.landlord_mode;
  v_label text;
  v_link text := '/mon-logement/loyer';
begin
  select st.month, st.management_mode into v_month, v_mode from public.landlord_statements st where st.id = new.statement_id;
  v_label := public.rent_month_label(v_month);

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status = 'ready' then
      perform public.notify(new.student_id, 'rent_cash_ready', 'Loyer prêt pour la collecte',
        v_label || ' · ' || public.rent_collector_label(v_mode) || ' est informé. Aucun paiement n’est confirmé à ce stade.', v_link, new.id);
    elsif new.status = 'submitted' then
      perform public.notify(new.student_id, 'rent_submitted', 'Justificatif de loyer transmis',
        v_label || ' · ' || new.amount_tnd || ' TND · AlmaDwell vérifie votre paiement.', v_link, new.id);
    elsif new.status = 'validated' then
      perform public.notify(new.student_id, 'rent_validated', 'Paiement du loyer confirmé',
        v_label || ' · ' || coalesce(new.amount_tnd::text || ' TND · ', '') || 'le règlement de ce mois a été validé.', v_link, new.id);
    elsif new.status = 'correction' then
      perform public.notify(new.student_id, 'rent_correction', 'Justificatif de loyer à corriger',
        v_label || ' · ' || coalesce(new.correction_note, 'Merci de transmettre un nouveau justificatif.'), v_link, new.id);
    end if;
  end if;

  if new.collector_declared_at is not null and (tg_op = 'INSERT' or old.collector_declared_at is null) then
    perform public.notify(new.student_id, 'rent_collector_declared', 'Remise du loyer déclarée',
      v_label || ' · le collecteur a déclaré avoir reçu votre loyer. La validation AlmaDwell reste à venir.', v_link, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists rent_submissions_notify on public.rent_submissions;
create trigger rent_submissions_notify
after insert or update of status, collector_declared_at on public.rent_submissions
for each row execute function public.notify_rent_submission();

create or replace function public.notify_rent_delay()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_label text;
  v_link text := '/mon-logement/loyer';
begin
  select public.rent_month_label(st.month) into v_label from public.landlord_statements st where st.id = new.statement_id;
  if tg_op = 'INSERT' then
    if new.kind = 'request' then
      perform public.notify(new.student_id, 'rent_delay_requested', 'Demande de délai envoyée',
        v_label || ' · date souhaitée ' || public.fr_day(new.requested_date) || '. Votre échéance reste inchangée jusqu’à validation.', v_link, new.id);
    else
      perform public.notify(new.student_id, 'rent_delay_requested', 'Retard signalé',
        v_label || ' · votre signalement est enregistré. L’échéance initiale reste applicable.', v_link, new.id);
    end if;
  elsif new.status is distinct from old.status then
    if new.status = 'approved' then
      perform public.notify(new.student_id, 'rent_delay_granted', 'Délai accordé',
        v_label || ' · nouvelle échéance : ' || public.fr_day(new.requested_date) || '.', v_link, new.id);
    elsif new.status = 'rejected' then
      perform public.notify(new.student_id, 'rent_delay_refused', 'Demande de délai refusée',
        v_label || ' · l’échéance initiale reste applicable.' || coalesce(' ' || new.decision_note, ''), v_link, new.id);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists rent_delay_requests_notify on public.rent_delay_requests;
create trigger rent_delay_requests_notify
after insert or update of status on public.rent_delay_requests
for each row execute function public.notify_rent_delay();

-- A new monthly line (generated by the team) is announced to the student of the lease,
-- except when the student's own action created it.
create or replace function public.notify_rent_month_opened()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student uuid;
begin
  select student_id into v_student from public.lease_contracts where id = new.lease_contract_id;
  if v_student is null or v_student = auth.uid() then
    return new;
  end if;
  perform public.notify(v_student, 'rent_month_opened', 'Loyer de ' || lower(public.rent_month_label(new.month)),
    'Échéance le ' || public.fr_day(coalesce(new.due_date, new.month + 4)) || ' · ' || new.rent_tnd || ' TND.', '/mon-logement/loyer', new.id);
  return new;
end;
$$;

drop trigger if exists landlord_statements_notify_student on public.landlord_statements;
create trigger landlord_statements_notify_student
after insert on public.landlord_statements
for each row execute function public.notify_rent_month_opened();

-- ---------------------------------------------------------------------------
-- 8. Droits
-- ---------------------------------------------------------------------------
revoke execute on function public.notify_rent_submission() from public, anon, authenticated;
revoke execute on function public.notify_rent_delay() from public, anon, authenticated;
revoke execute on function public.notify_rent_month_opened() from public, anon, authenticated;

revoke execute on function public.student_rent_overview() from public, anon;
revoke execute on function public.student_submit_rent_payment(uuid, date, text, text, numeric, date, text, text) from public, anon;
revoke execute on function public.student_rent_cash_ready(uuid, date) from public, anon;
revoke execute on function public.student_request_rent_delay(uuid, date, text, date, text) from public, anon;
revoke execute on function public.staff_rent_open_next_month(uuid) from public, anon;
grant execute on function public.student_rent_overview() to authenticated;
grant execute on function public.student_submit_rent_payment(uuid, date, text, text, numeric, date, text, text) to authenticated;
grant execute on function public.student_rent_cash_ready(uuid, date) to authenticated;
grant execute on function public.student_request_rent_delay(uuid, date, text, date, text) to authenticated;
grant execute on function public.staff_rent_open_next_month(uuid) to authenticated;

notify pgrst, 'reload schema';
