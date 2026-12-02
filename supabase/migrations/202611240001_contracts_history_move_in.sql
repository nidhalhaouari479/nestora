-- Nestora · Contrats clients (historique, motif de fin) + Contrat & emménagement des étudiants.
-- À appliquer après 202611090011_listing_other_type_private_maps.sql.
--
--   • landlord_contracts.end_reason : motif obligatoire quand l'équipe termine un contrat client.
--   • contract_events : historique administratif d'un contrat (client ou étudiant), affiché
--     dans la fiche du contrat (« Contrat mis en vigueur », « Document remplacé »…).
--   • lease_move_ins : un seul rendez-vous par contrat étudiant pour signer le contrat, faire
--     l'état des lieux, vérifier l'inventaire et remettre les clés. La clôture met le contrat
--     « En vigueur ». Le PDF signé reste lease_contracts.document_path ; les versions de
--     préparation sont listées dans draft_documents (bucket privé contract-documents).

alter table public.landlord_contracts add column if not exists end_reason text;

-- ---------------------------------------------------------------------------
-- Historique des contrats
-- ---------------------------------------------------------------------------
create table if not exists public.contract_events (
  id uuid primary key default gen_random_uuid(),
  contract_kind text not null check (contract_kind in ('client', 'lease')),
  contract_id uuid not null,
  message text not null check (length(trim(message)) > 0),
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists contract_events_contract_idx on public.contract_events (contract_kind, contract_id, created_at desc);

alter table public.contract_events enable row level security;

drop policy if exists "Staff read contract events" on public.contract_events;
create policy "Staff read contract events" on public.contract_events
for select to authenticated using (public.staff_has_permission('landlords.view'));
drop policy if exists "Staff add contract events" on public.contract_events;
create policy "Staff add contract events" on public.contract_events
for insert to authenticated with check (public.staff_has_permission('landlords.manage'));

-- ---------------------------------------------------------------------------
-- Contrat & emménagement (un rendez-vous unique par contrat étudiant)
-- ---------------------------------------------------------------------------
create table if not exists public.lease_move_ins (
  lease_contract_id uuid primary key references public.lease_contracts(id) on delete cascade,
  -- 1. Préparation
  draft_documents jsonb not null default '[]'::jsonb,       -- [{ path, name, at }]
  doc_ready boolean not null default false,
  payment_verified boolean not null default false,          -- contrôle manuel (contrat sans dossier)
  -- 2. Rendez-vous
  appointment_date date,
  appointment_time time,
  first_proposed_date date,
  staff_id uuid references public.staff_members(user_id) on delete set null,
  place text not null default '',
  student_agreed boolean not null default false,
  landlord_agreed boolean not null default false,
  confirmed_at timestamptz,
  -- 3. Sur place
  student_signed boolean not null default false,
  landlord_signed boolean not null default false,
  condition_items jsonb not null default '[]'::jsonb,       -- [{ label, value, note }]
  equipment_items jsonb not null default '[]'::jsonb,       -- [{ label, qty, condition, note }]
  photo_paths text[] not null default '{}',
  notes text not null default '',
  student_inspection_ack boolean not null default false,
  staff_inspection_ack boolean not null default false,
  keys_count integer not null default 0 check (keys_count >= 0 and keys_count <= 30),
  keys_ack boolean not null default false,
  -- 4. Clôture
  completed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (completed_at is null or confirmed_at is not null)
);

drop trigger if exists lease_move_ins_set_updated_at on public.lease_move_ins;
create trigger lease_move_ins_set_updated_at before update on public.lease_move_ins
for each row execute function public.set_updated_at();

alter table public.lease_move_ins enable row level security;

drop policy if exists "Staff read move-ins" on public.lease_move_ins;
create policy "Staff read move-ins" on public.lease_move_ins
for select to authenticated using (public.staff_has_permission('landlords.view'));
drop policy if exists "Staff write move-ins" on public.lease_move_ins;
create policy "Staff write move-ins" on public.lease_move_ins
for all to authenticated using (public.staff_has_permission('landlords.manage'))
with check (public.staff_has_permission('landlords.manage'));
