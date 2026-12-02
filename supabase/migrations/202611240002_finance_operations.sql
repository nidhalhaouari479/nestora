-- Finances du backoffice : paiements de réservation, loyers mensuels, commissions & reversements,
-- remboursements & corrections. À appliquer après 202611240001_contracts_history_move_in.sql.
--
-- Principe commun : une preuve reçue ne vaut jamais encaissement. Chaque montant confirmé porte une
-- référence indépendante (relevé bancaire, prestataire…) unique dans tout le registre financier.
-- Les écritures sont faites par le serveur du backoffice (clé de service) après contrôle des permissions.

-- ---------------------------------------------------------------------------
-- 0. Registre des références : une référence bancaire ne peut servir qu'une fois
-- ---------------------------------------------------------------------------
create table if not exists public.finance_references (
  reference_key text primary key check (length(reference_key) between 4 and 80),
  reference text not null,
  entity_kind text not null check (entity_kind in ('booking_payment', 'rent_payment', 'settlement', 'finance_case')),
  entity_id uuid not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 1. Paiements de réservation : contrôle indépendant de chaque preuve
-- ---------------------------------------------------------------------------
alter table public.payments alter column amount_tnd type numeric(12,2);

alter table public.payments
  add column if not exists review_status text not null default 'pending'
    check (review_status in ('missing', 'pending', 'mismatch', 'duplicate', 'issue', 'failed', 'verified', 'cancelled', 'refunded')),
  add column if not exists purpose text check (purpose is null or length(purpose) <= 120),
  add column if not exists expected_tnd numeric(12,2) check (expected_tnd is null or expected_tnd > 0),
  add column if not exists due_date date,
  add column if not exists recipient text not null default 'nestora' check (recipient in ('nestora', 'landlord')),
  add column if not exists claimed_reference text check (claimed_reference is null or length(claimed_reference) <= 60),
  add column if not exists proof_uploaded_at timestamptz,
  add column if not exists verified_amount_tnd numeric(12,2),
  add column if not exists bank_reference text check (bank_reference is null or length(bank_reference) <= 60),
  add column if not exists transaction_date date,
  add column if not exists method text,
  add column if not exists verification_source text,
  add column if not exists verified_by uuid references auth.users(id) on delete set null,
  add column if not exists verifier_name text,
  add column if not exists issue_note text check (issue_note is null or length(issue_note) <= 600);

-- Existing rows: same meaning as before (submitted → à vérifier, reconciled → confirmé, rejected → échoué).
update public.payments set
  review_status = case status
    when 'reconciled' then 'verified'
    when 'rejected' then 'failed'
    else case when proof_path is null then 'missing' else 'pending' end end,
  verified_amount_tnd = case when status = 'reconciled' then amount_tnd end
where expected_tnd is null;
update public.payments set expected_tnd = amount_tnd where expected_tnd is null;
update public.payments set due_date = (submitted_at at time zone 'Africa/Tunis')::date where due_date is null;
update public.payments set proof_uploaded_at = submitted_at where proof_path is not null and proof_uploaded_at is null;

create index if not exists payments_review_status_idx on public.payments (review_status, submitted_at desc);

-- New student payments: the amount declared is also the amount expected unless set otherwise.
create or replace function public.payments_defaults()
returns trigger
language plpgsql
as $$
begin
  new.expected_tnd := coalesce(new.expected_tnd, new.amount_tnd);
  new.due_date := coalesce(new.due_date, (now() at time zone 'Africa/Tunis')::date);
  if new.proof_path is not null then
    new.proof_uploaded_at := coalesce(new.proof_uploaded_at, now());
  elsif new.review_status = 'pending' then
    new.review_status := 'missing';
  end if;
  return new;
end;
$$;

drop trigger if exists payments_set_defaults on public.payments;
create trigger payments_set_defaults before insert on public.payments
for each row execute function public.payments_defaults();

-- ---------------------------------------------------------------------------
-- 2. Loyers mensuels : échéance par contrat et par mois, encaissements enregistrés un par un
-- ---------------------------------------------------------------------------
alter table public.lease_contracts
  add column if not exists rent_due_day smallint not null default 5 check (rent_due_day between 1 and 28);

alter table public.landlord_statements
  add column if not exists due_date date,
  add column if not exists reminder_dates date[] not null default '{}';

update public.landlord_statements set due_date = month + 4 where due_date is null;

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
    (landlord_id, lease_contract_id, month, management_mode, rent_tnd, commission_rate, commission_tnd, net_to_landlord_tnd, due_date, created_by)
  select l.landlord_id, l.id, v_month, l.collected_by, l.monthly_rent_tnd,
         round((l.monthly_rent_tnd - l.owner_rent_tnd) * 100.0 / l.owner_rent_tnd, 2),
         l.monthly_rent_tnd - l.owner_rent_tnd,
         l.owner_rent_tnd,
         v_month + (least(l.rent_due_day, extract(day from v_end)::int) - 1),
         auth.uid()
  from public.lease_contracts l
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

create table if not exists public.rent_payments (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.landlord_statements(id) on delete cascade,
  amount_tnd numeric(12,2) not null check (amount_tnd > 0),
  paid_on date not null,
  reference text not null check (length(reference) between 4 and 70),
  source text not null check (length(source) <= 160),
  -- verified = encaissement constaté par Nestora ; reported = déclaré par le propriétaire (client responsable).
  kind text not null check (kind in ('verified', 'reported')),
  file_path text,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_by_name text,
  verified_at timestamptz,
  verified_by uuid references auth.users(id) on delete set null,
  verified_by_name text,
  verification_reference text,
  created_at timestamptz not null default now()
);

create index if not exists rent_payments_statement_idx on public.rent_payments (statement_id, paid_on);

-- ---------------------------------------------------------------------------
-- 3. Commissions & reversements : mouvements entre Nestora et les propriétaires
-- ---------------------------------------------------------------------------
create table if not exists public.landlord_settlements (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.landlord_statements(id) on delete cascade,
  -- payout = Nestora verse au propriétaire (mandat) ; commission = le propriétaire verse la part Nestora (client responsable).
  kind text not null check (kind in ('payout', 'commission')),
  amount_tnd numeric(12,2) not null check (amount_tnd > 0),
  paid_on date not null,
  method text not null check (length(method) <= 60),
  reference text not null check (length(reference) between 5 and 70),
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_by_name text,
  created_at timestamptz not null default now()
);

create index if not exists landlord_settlements_statement_idx on public.landlord_settlements (statement_id, paid_on);

-- Programmation d'un versement (mandat), échéance contractuelle du règlement, litige.
alter table public.landlord_statements
  add column if not exists payout_scheduled_on date,
  add column if not exists payout_scheduled_by_name text,
  add column if not exists settlement_due_on date,
  add column if not exists dispute_note text check (dispute_note is null or length(dispute_note) <= 600),
  add column if not exists disputed_at timestamptz;

-- ---------------------------------------------------------------------------
-- 4. Remboursements & corrections : décision → approbation → exécution → clôture
-- ---------------------------------------------------------------------------
create table if not exists public.finance_cases (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  payment_id uuid not null references public.payments(id) on delete restrict,
  kind text not null check (kind in ('refund', 'correction')),
  status text not null default 'review' check (status in ('review', 'pending', 'approved', 'done', 'refused')),
  origin text not null,
  reason text not null check (length(reason) between 8 and 600),
  decision_kind text check (decision_kind in ('refund', 'retain', 'correction')),
  refund_tnd numeric(12,2) check (refund_tnd is null or refund_tnd >= 0),
  retained_tnd numeric(12,2) check (retained_tnd is null or retained_tnd >= 0),
  corrected_tnd numeric(12,2) check (corrected_tnd is null or corrected_tnd >= 0),
  decision_note text check (decision_note is null or length(decision_note) <= 600),
  maker_id uuid references auth.users(id) on delete set null,
  maker_name text,
  decided_at timestamptz,
  approver_id uuid references auth.users(id) on delete set null,
  approver_name text,
  approved_at timestamptz,
  executed_by uuid references auth.users(id) on delete set null,
  executor_name text,
  executed_at timestamptz,
  execution_date date,
  execution_method text,
  execution_reference text,
  execution_amount_tnd numeric(12,2),
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One open case per payment.
create unique index if not exists finance_cases_one_open_idx on public.finance_cases (payment_id)
  where status in ('review', 'pending', 'approved');

drop trigger if exists finance_cases_set_updated_at on public.finance_cases;
create trigger finance_cases_set_updated_at before update on public.finance_cases
for each row execute function public.set_updated_at();

-- History of every finance entity (payment, rent line, settlement line, case).
create table if not exists public.finance_events (
  id uuid primary key default gen_random_uuid(),
  entity_kind text not null check (entity_kind in ('booking_payment', 'statement', 'finance_case')),
  entity_id uuid not null,
  action text not null,
  note text,
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text,
  created_at timestamptz not null default now()
);

create index if not exists finance_events_entity_idx on public.finance_events (entity_kind, entity_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 5. Stockage : justificatifs déposés par l'équipe dans le bucket privé payment-proofs (dossier staff/)
-- ---------------------------------------------------------------------------
-- Rien à créer : le bucket existe (202610170003). Le serveur écrit avec la clé de service.

-- ---------------------------------------------------------------------------
-- 6. RLS : lecture par l'équipe, écriture réservée au serveur (clé de service)
-- ---------------------------------------------------------------------------
alter table public.finance_references enable row level security;
alter table public.rent_payments enable row level security;
alter table public.landlord_settlements enable row level security;
alter table public.finance_cases enable row level security;
alter table public.finance_events enable row level security;

drop policy if exists "Staff read rent payments" on public.rent_payments;
create policy "Staff read rent payments" on public.rent_payments
for select to authenticated using (public.staff_has_permission('landlord_finance.manage'));

drop policy if exists "Staff read settlements" on public.landlord_settlements;
create policy "Staff read settlements" on public.landlord_settlements
for select to authenticated using (public.staff_has_permission('landlord_finance.manage'));

drop policy if exists "Staff read finance cases" on public.finance_cases;
create policy "Staff read finance cases" on public.finance_cases
for select to authenticated using (public.staff_has_permission('payments.view'));

drop policy if exists "Staff read finance events" on public.finance_events;
create policy "Staff read finance events" on public.finance_events
for select to authenticated using (public.staff_has_permission('payments.view'));

drop policy if exists "Staff read finance references" on public.finance_references;
create policy "Staff read finance references" on public.finance_references
for select to authenticated using (public.staff_has_permission('payments.view'));

notify pgrst, 'reload schema';
