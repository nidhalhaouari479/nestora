-- Nestora · Type « Autre » saisi librement + lien Google Maps privé.
-- À appliquer après 202611090010_contract_documents.sql.
--
--   • listing_type 'other' : le type exact est saisi dans listings.listing_type_custom
--     (affiché aux étudiants à la place de « S+1 », « Chambre privée »…).
--   • Deux liens Google Maps :
--       listings.maps_url                     = lien affiché aux étudiants (ex. le quartier) ;
--       listing_private_info.private_maps_url = adresse exacte, réservée à l'équipe.
--     listings est lisible par tout le monde (maisons publiées) : le lien privé est donc rangé
--     dans une table à part, protégée par RLS (properties.view / properties.manage).
--   • Les liens saisis jusqu'ici étaient l'adresse privée : ils passent dans la table privée et
--     le lien étudiant est vidé (à renseigner dans chaque maison).

alter type public.listing_type add value if not exists 'other';

alter table public.listings
  add column if not exists listing_type_custom text check (listing_type_custom is null or length(trim(listing_type_custom)) between 2 and 60);

create table if not exists public.listing_private_info (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  private_maps_url text check (private_maps_url is null or private_maps_url ~* '^https?://'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.listing_private_info enable row level security;

drop policy if exists "Staff read listing private info" on public.listing_private_info;
create policy "Staff read listing private info" on public.listing_private_info
for select to authenticated using (public.staff_has_permission('properties.view'));

drop policy if exists "Staff write listing private info" on public.listing_private_info;
create policy "Staff write listing private info" on public.listing_private_info
for all to authenticated using (public.staff_has_permission('properties.manage'))
with check (public.staff_has_permission('properties.manage'));

-- Existing links were the private address: keep them for the team, hide them from students.
insert into public.listing_private_info (listing_id, private_maps_url)
select id, maps_url from public.listings where maps_url is not null and maps_url ~* '^https?://'
on conflict (listing_id) do nothing;

update public.listings set maps_url = null where maps_url is not null;
