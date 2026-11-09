-- Nestora · Correctif : enregistrer le pourcentage dans Réglages échouait.
-- À appliquer après 202611090008_single_nestora_percentage.sql.
--
-- Supabase (extension safeupdate) refuse tout UPDATE sans WHERE lancé depuis l'API. Le trigger
-- qui recalcule le prix des maisons quand le pourcentage change faisait un UPDATE sans WHERE,
-- ce qui annulait l'enregistrement des Réglages.

create or replace function public.app_settings_reprice_listings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.listings set base_price_tnd = base_price_tnd where id is not null;
  return null;
end;
$$;
