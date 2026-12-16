-- AlmaDwell · « Confiance » devient une liste de caractéristiques (étape 2/2, après 202612120002).
-- Les 4 cases fixes (visité sur place, adresse, photos, bailleur) deviennent des éléments de la liste
-- « Confiance », modifiables dans Caractéristiques ; l'équipe peut en ajouter d'autres.
-- Les colonnes booléennes de listings sont conservées (badge « Logement vérifié », portail client…) :
-- un trigger les recalcule à partir des éléments cochés, via leur code stable.

-- ---------------------------------------------------------------------------
-- 1. Les 4 éléments existants (codes = noms des colonnes booléennes)
-- ---------------------------------------------------------------------------
insert into public.listing_features (kind, code, name, icon, sort_order) values
  ('trust', 'verified_onsite', 'Visité sur place', 'check', 1),
  ('trust', 'address_verified', 'Adresse vérifiée', 'map-pin', 2),
  ('trust', 'photos_verified', 'Photos vérifiées', 'camera', 3),
  ('trust', 'landlord_verified', 'Bailleur vérifié', 'id-card', 4)
on conflict (kind, code) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Reprise des cases déjà cochées sur chaque maison
-- ---------------------------------------------------------------------------
insert into public.listing_feature_values (listing_id, feature_id)
select l.id, f.id
from public.listings l
join public.listing_features f on f.kind = 'trust' and (
  (f.code = 'verified_onsite' and l.verified_onsite) or (f.code = 'address_verified' and l.address_verified)
  or (f.code = 'photos_verified' and l.photos_verified) or (f.code = 'landlord_verified' and l.landlord_verified))
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 3. Colonnes booléennes tenues à jour depuis la liste
-- ---------------------------------------------------------------------------
create or replace function public.sync_listing_trust_flags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing uuid := coalesce(new.listing_id, old.listing_id);
begin
  update public.listings l set
    verified_onsite = exists (select 1 from public.listing_feature_values v join public.listing_features f on f.id = v.feature_id
      where v.listing_id = l.id and f.kind = 'trust' and f.code = 'verified_onsite'),
    address_verified = exists (select 1 from public.listing_feature_values v join public.listing_features f on f.id = v.feature_id
      where v.listing_id = l.id and f.kind = 'trust' and f.code = 'address_verified'),
    photos_verified = exists (select 1 from public.listing_feature_values v join public.listing_features f on f.id = v.feature_id
      where v.listing_id = l.id and f.kind = 'trust' and f.code = 'photos_verified'),
    landlord_verified = exists (select 1 from public.listing_feature_values v join public.listing_features f on f.id = v.feature_id
      where v.listing_id = l.id and f.kind = 'trust' and f.code = 'landlord_verified')
  where l.id = v_listing;
  return null;
end;
$$;

drop trigger if exists listing_feature_values_sync_trust on public.listing_feature_values;
create trigger listing_feature_values_sync_trust
after insert or delete on public.listing_feature_values
for each row execute function public.sync_listing_trust_flags();
