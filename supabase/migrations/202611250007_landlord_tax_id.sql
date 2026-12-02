-- Clients (propriétaires) : matricule fiscal, optionnel.
-- À appliquer après 202611250006_client_commission.sql.
-- Format libre (ex. 1234567/A/M/000), 30 caractères maximum.

alter table public.landlords
  add column if not exists tax_id text check (tax_id is null or length(tax_id) <= 30);

notify pgrst, 'reload schema';
