-- AlmaDwell · Informations complémentaires d'une maison (après 202612120005).
-- Lignes clé / valeur libres ajoutées par l'équipe sur la page de vérification (ex. : « Étage » → « 2e »).
-- Stockées dans listings.extra_info : [{"label": "...", "value": "..."}, ...] dans l'ordre saisi.
-- Comme les autres écritures de la vérification, tout passe par une fonction security definer
-- (permission properties.manage) qui enregistre le changement dans l'historique.

alter table public.listings
  add column if not exists extra_info jsonb not null default '[]'::jsonb;

alter table public.listings drop constraint if exists listings_extra_info_is_array;
alter table public.listings add constraint listings_extra_info_is_array check (jsonb_typeof(extra_info) = 'array');

create or replace function public.staff_listing_set_extra_info(p_id uuid, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items jsonb;
  v_old jsonb;
  v_count int;
begin
  if not public.staff_has_permission('properties.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Liste d’informations invalide.' using errcode = 'check_violation'; end if;

  -- Trim, drop fully empty rows, keep the typed order.
  select coalesce(jsonb_agg(jsonb_build_object('label', r.label, 'value', r.value) order by r.ord), '[]'::jsonb)
  into v_items
  from (
    select ord, coalesce(trim(e ->> 'label'), '') as label, coalesce(trim(e ->> 'value'), '') as value
    from jsonb_array_elements(p_items) with ordinality as t(e, ord)
  ) r
  where r.label <> '' or r.value <> '';

  v_count := jsonb_array_length(v_items);
  if v_count > 30 then raise exception '30 lignes maximum.' using errcode = 'check_violation'; end if;
  if exists (select 1 from jsonb_array_elements(v_items) e where e ->> 'label' = '' or e ->> 'value' = '') then
    raise exception 'Chaque ligne doit avoir une clé et une valeur.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from jsonb_array_elements(v_items) e where length(e ->> 'label') > 60 or length(e ->> 'value') > 300) then
    raise exception 'Clé : 60 caractères maximum · valeur : 300 caractères maximum.' using errcode = 'check_violation';
  end if;
  if (select count(distinct lower(e ->> 'label')) from jsonb_array_elements(v_items) e) <> v_count then
    raise exception 'Une même clé apparaît deux fois.' using errcode = 'check_violation';
  end if;

  select extra_info into v_old from public.listings where id = p_id for update;
  if not found then raise exception 'Maison introuvable.' using errcode = 'no_data_found'; end if;
  if v_old = v_items then return; end if;

  update public.listings set extra_info = v_items where id = p_id;
  perform public.log_listing_verification(p_id, 'wait', 'Informations complémentaires mises à jour',
    case when v_count = 0 then 'Toutes les lignes ont été supprimées.' else v_count || ' ligne(s) : '
      || (select string_agg(e ->> 'label', ', ') from jsonb_array_elements(v_items) e) || '.' end);
end;
$$;

revoke execute on function public.staff_listing_set_extra_info(uuid, jsonb) from public, anon;
grant execute on function public.staff_listing_set_extra_info(uuid, jsonb) to authenticated;
