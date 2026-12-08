-- Nestora · Espace client : demandes de modification et état des maisons.
-- À appliquer après 202611250009_partner_faculties.sql.
--
--   • Nouvel état de maison « unavailable » (Non disponible) : la maison n'est plus proposée aux étudiants,
--     comme « rented » (Louée). Le client peut passer sa maison de En ligne ↔ Non disponible ↔ Louée.
--     Il ne peut ni publier un brouillon ni toucher à une maison archivée.
--   • listing_change_requests : messages envoyés par le client depuis la fiche d'une maison
--     (« Demander une modification ») et journal des changements d'état faits par le client.
--     L'équipe les lit et les traite dans le backoffice (page « Demandes clients »).
--   • Les écritures côté client passent par le serveur du backoffice (clé service, après vérification
--     que la maison appartient bien au client) : aucune policy d'écriture n'est ouverte aux clients.

-- ---------------------------------------------------------------------------
-- 1. État « Non disponible »
-- ---------------------------------------------------------------------------
alter type public.listing_status add value if not exists 'unavailable';

-- ---------------------------------------------------------------------------
-- 2. Demandes des clients
-- ---------------------------------------------------------------------------
create table if not exists public.listing_change_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  landlord_id uuid not null references public.landlords(id) on delete cascade,
  -- change = message « Demander une modification » ; status = changement d'état fait par le client.
  kind text not null default 'change' check (kind in ('change', 'status')),
  message text not null default '' check (length(message) <= 2000),
  from_status text,
  to_status text,
  status text not null default 'open' check (status in ('open', 'done')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  handled_by uuid references auth.users(id) on delete set null,
  handled_at timestamptz,
  constraint listing_change_requests_content check (
    (kind = 'change' and length(trim(message)) >= 3) or (kind = 'status' and to_status is not null))
);

create index if not exists listing_change_requests_queue_idx on public.listing_change_requests (status, created_at desc);
create index if not exists listing_change_requests_listing_idx on public.listing_change_requests (listing_id, created_at desc);

alter table public.listing_change_requests enable row level security;

drop policy if exists "Staff read client requests" on public.listing_change_requests;
create policy "Staff read client requests" on public.listing_change_requests
for select to authenticated using (public.staff_has_permission('properties.view'));

drop policy if exists "Staff handle client requests" on public.listing_change_requests;
create policy "Staff handle client requests" on public.listing_change_requests
for update to authenticated
using (public.staff_has_permission('properties.manage'))
with check (public.staff_has_permission('properties.manage'));

notify pgrst, 'reload schema';
