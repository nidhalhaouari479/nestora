-- Clients (propriétaires) : état de vérification géré par l'équipe dans la liste des clients.
-- À appliquer après 202611250007_landlord_tax_id.sql.
--
-- pending = « À vérifier » (par défaut), approved = « Approuvé », rejected = « Refusé ».
-- Dans le backoffice, chaque clic sur la pastille passe à l'état suivant :
-- Approuvé → À vérifier → Refusé → Approuvé.

alter table public.landlords
  add column if not exists verification_status text not null default 'pending'
    check (verification_status in ('pending', 'approved', 'rejected')),
  add column if not exists verification_updated_at timestamptz,
  add column if not exists verification_updated_by uuid references auth.users(id) on delete set null;

notify pgrst, 'reload schema';
