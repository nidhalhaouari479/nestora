-- AlmaDwell · Vérification des maisons (maquette « Feature 02 »).
-- Statut de vérification distinct du statut de publication : En attente / Approuvée / Rejetée.
-- Règle appliquée par la base (donc pour le backoffice, le portail client et toute autre écriture) :
-- une maison ne peut passer « Publiée » que si sa vérification est approuvée.
-- Si la vérification d'une maison publiée est retirée (en attente ou rejetée), elle est dépubliée (brouillon).

alter table public.listings
  add column if not exists verification_status text not null default 'pending'
    check (verification_status in ('pending', 'approved', 'rejected')),
  add column if not exists verification_note text,
  add column if not exists verification_updated_at timestamptz,
  add column if not exists verification_updated_by uuid references auth.users(id) on delete set null;

-- Les maisons déjà mises en ligne (publiées, louées ou non disponibles) gardent leur droit de publication.
update public.listings
set verification_status = 'approved', verification_updated_at = now()
where status in ('published', 'rented', 'unavailable') and verification_status = 'pending';

create or replace function public.enforce_listing_verification()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'published' and new.verification_status <> 'approved' then
    if tg_op = 'UPDATE' and old.status = 'published' and new.verification_status is distinct from old.verification_status then
      -- Vérification retirée : la maison quitte l'application étudiante.
      new.status := 'draft';
    else
      raise exception 'Maison non vérifiée : approuve sa vérification avant de la publier.' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists listings_enforce_verification on public.listings;
create trigger listings_enforce_verification
before insert or update of status, verification_status on public.listings
for each row execute function public.enforce_listing_verification();
