-- Nestora · Pourcentage Nestora sur chaque maison (Réglages) : deux prix par maison.
-- À appliquer après 202611090006_landlord_management_modes.sql.
--
--   • base_price_tnd / base_sale_price_tnd : prix saisis dans le backoffice (prix du propriétaire).
--   • price_tnd / sale_price_tnd           : prix affichés = prix saisi + pourcentage, arrondis au dinar.
--     Ils sont TOUJOURS calculés par le trigger listings_apply_markup : toutes les formules du site
--     (affichage, filtres de budget, Instant Booking, loyers des contrats, finances) utilisent
--     donc automatiquement le prix + pourcentage.
--   • Changer le pourcentage dans Réglages recalcule les prix de toutes les maisons.

-- ---------------------------------------------------------------------------
-- 1. Réglage
-- ---------------------------------------------------------------------------
alter table public.app_settings
  add column if not exists listing_markup_pct numeric(5,2) not null default 0 check (listing_markup_pct >= 0 and listing_markup_pct <= 100);

create or replace function public.marked_up_price(p_base integer, p_pct numeric)
returns integer
language sql
immutable
as $$
  select case when p_base is null then null else round(p_base * (1 + coalesce(p_pct, 0) / 100))::integer end
$$;

create or replace function public.current_listing_markup_pct()
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select listing_markup_pct from public.app_settings where id), 0)
$$;

-- ---------------------------------------------------------------------------
-- 2. Deux prix par maison
-- ---------------------------------------------------------------------------
alter table public.listings
  add column if not exists base_price_tnd integer,
  add column if not exists base_sale_price_tnd integer;

-- Existing houses: the price entered so far becomes the base price.
update public.listings set base_price_tnd = price_tnd where base_price_tnd is null;
update public.listings set base_sale_price_tnd = sale_price_tnd where base_sale_price_tnd is null and sale_price_tnd is not null;

alter table public.listings alter column base_price_tnd set not null;
do $$ begin
  alter table public.listings add constraint listings_base_price_check check (base_price_tnd > 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.listings add constraint listings_base_sale_price_check
    check (base_sale_price_tnd is null or (base_sale_price_tnd > 0 and base_sale_price_tnd < base_price_tnd));
exception when duplicate_object then null; end $$;

create or replace function public.listings_apply_markup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pct numeric := public.current_listing_markup_pct();
begin
  -- Old writers that only send price_tnd on insert: that price is the base price.
  if tg_op = 'INSERT' then
    new.base_price_tnd := coalesce(new.base_price_tnd, new.price_tnd);
    new.base_sale_price_tnd := coalesce(new.base_sale_price_tnd, new.sale_price_tnd);
  end if;
  new.price_tnd := public.marked_up_price(new.base_price_tnd, v_pct);
  new.sale_price_tnd := public.marked_up_price(new.base_sale_price_tnd, v_pct);
  return new;
end;
$$;

drop trigger if exists listings_apply_markup on public.listings;
create trigger listings_apply_markup before insert or update on public.listings
for each row execute function public.listings_apply_markup();

-- New percentage → every house is recalculated.
create or replace function public.app_settings_reprice_listings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.listings set base_price_tnd = base_price_tnd;
  return null;
end;
$$;

drop trigger if exists app_settings_reprice_listings on public.app_settings;
create trigger app_settings_reprice_listings after update of listing_markup_pct on public.app_settings
for each row when (old.listing_markup_pct is distinct from new.listing_markup_pct)
execute function public.app_settings_reprice_listings();

-- Recompute now (no-op while the percentage is 0).
update public.listings set base_price_tnd = base_price_tnd;

-- ---------------------------------------------------------------------------
-- 3. admin_save_listing : le prix saisi est le prix de base (le trigger calcule le prix affiché)
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_listing(
  p_id uuid,
  p_data jsonb,
  p_university_ids text[],
  p_photos jsonb default null,
  p_features jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_id;
  v_landlord uuid := nullif(p_data ->> 'landlord_id', '')::uuid;
  v_status public.listing_status := coalesce(nullif(p_data ->> 'status', ''), 'draft')::public.listing_status;
  v_universities text[] := array(select distinct u from unnest(coalesce(p_university_ids, '{}')) as u where u <> '');
  v_base text := coalesce(nullif(p_data ->> 'slug', ''), 'maison');
  v_slug text;
  v_suffix integer := 1;
  v_published_at timestamptz;
begin
  if not public.staff_has_permission('properties.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if v_landlord is null or not exists (select 1 from public.landlords where id = v_landlord and is_active) then
    raise exception 'Choisis un client actif pour cette maison.' using errcode = 'check_violation';
  end if;

  if cardinality(v_universities) = 0 then
    raise exception 'Choisis au moins une faculté.' using errcode = 'check_violation';
  end if;

  if exists (select 1 from unnest(v_universities) as u where not exists (select 1 from public.universities where id = u)) then
    raise exception 'Une des facultés choisies n''existe plus.' using errcode = 'check_violation';
  end if;

  if coalesce(trim(p_data ->> 'title'), '') = '' then
    raise exception 'Le titre est obligatoire.' using errcode = 'check_violation';
  end if;

  if coalesce(p_data ->> 'gender', '') not in ('girls', 'boys', 'all') then
    raise exception 'Choisis le public accueilli : filles, garçons ou tous.' using errcode = 'check_violation';
  end if;

  if nullif(p_data ->> 'sale_price_tnd', '') is not null
     and (p_data ->> 'sale_price_tnd')::integer >= (p_data ->> 'price_tnd')::integer then
    raise exception 'Le prix soldé doit être inférieur au prix.' using errcode = 'check_violation';
  end if;

  -- Unique slug: maison, maison-2, maison-3…
  v_slug := v_base;
  while exists (select 1 from public.listings where slug = v_slug and id is distinct from v_id) loop
    v_suffix := v_suffix + 1;
    v_slug := v_base || '-' || v_suffix;
  end loop;

  if v_id is not null then
    select published_at into v_published_at from public.listings where id = v_id;
    if not found then
      raise exception 'Maison introuvable.' using errcode = 'no_data_found';
    end if;
  end if;
  if v_status = 'published' then
    v_published_at := coalesce(v_published_at, now());
  end if;

  if v_id is null then
    insert into public.listings (slug, title, short_title, headline, listing_type, neighborhood, base_price_tnd, available_from)
    values (v_slug, p_data ->> 'title', p_data ->> 'title', p_data ->> 'title', (p_data ->> 'listing_type')::public.listing_type,
            p_data ->> 'neighborhood', (p_data ->> 'price_tnd')::integer, (p_data ->> 'available_from')::date)
    returning id into v_id;
  end if;

  update public.listings set
    slug = v_slug,
    title = trim(p_data ->> 'title'),
    short_title = coalesce(nullif(trim(p_data ->> 'short_title'), ''), trim(p_data ->> 'title')),
    headline = coalesce(nullif(trim(p_data ->> 'headline'), ''), trim(p_data ->> 'title')),
    tagline = coalesce(p_data ->> 'tagline', ''),
    description = coalesce(p_data ->> 'description', ''),
    listing_type = (p_data ->> 'listing_type')::public.listing_type,
    landlord_id = v_landlord,
    university_id = v_universities[1],
    neighborhood = trim(p_data ->> 'neighborhood'),
    city = coalesce(nullif(trim(p_data ->> 'city'), ''), 'Tunis'),
    maps_url = nullif(trim(p_data ->> 'maps_url'), ''),
    base_price_tnd = (p_data ->> 'price_tnd')::integer,
    base_sale_price_tnd = nullif(p_data ->> 'sale_price_tnd', '')::integer,
    gender = (p_data ->> 'gender')::public.listing_gender,
    service_included = coalesce((p_data ->> 'service_included')::boolean, true),
    walk_minutes = coalesce((p_data ->> 'walk_minutes')::integer, 10),
    capacity = coalesce((p_data ->> 'capacity')::smallint, 1),
    available_places = coalesce((p_data ->> 'available_places')::smallint, 1),
    hold_slots_total = coalesce((p_data ->> 'hold_slots_total')::smallint, 3),
    hold_slots_available = least(coalesce((p_data ->> 'hold_slots_available')::smallint, 3), coalesce((p_data ->> 'hold_slots_total')::smallint, 3)),
    available_from = (p_data ->> 'available_from')::date,
    status = v_status,
    verified_onsite = coalesce((p_data ->> 'verified_onsite')::boolean, false),
    address_verified = coalesce((p_data ->> 'address_verified')::boolean, false),
    photos_verified = coalesce((p_data ->> 'photos_verified')::boolean, false),
    landlord_verified = coalesce((p_data ->> 'landlord_verified')::boolean, false),
    confidence_score = nullif(p_data ->> 'confidence_score', '')::smallint,
    availability_confirmed_at = now(),
    published_at = v_published_at
  where id = v_id;

  delete from public.listing_universities where listing_id = v_id;
  insert into public.listing_universities (listing_id, university_id)
  select v_id, u from unnest(v_universities) as u;

  if p_photos is not null then
    delete from public.listing_photos where listing_id = v_id;
    insert into public.listing_photos (listing_id, url, alt, position, sort_order)
    select v_id, t.photo ->> 'url', coalesce(t.photo ->> 'alt', ''), coalesce(nullif(t.photo ->> 'position', ''), 'center'), (t.idx - 1)::smallint
    from jsonb_array_elements(p_photos) with ordinality as t(photo, idx)
    where coalesce(t.photo ->> 'url', '') <> '';
  end if;

  delete from public.listing_feature_values where listing_id = v_id;
  insert into public.listing_feature_values (listing_id, feature_id, value)
  select v_id, f.id, left(coalesce(trim(item ->> 'value'), ''), 120)
  from jsonb_array_elements(coalesce(p_features, '[]'::jsonb)) as item
  join public.listing_features f on f.id::text = item ->> 'id'
  on conflict do nothing;

  return v_id;
end;
$$;

revoke execute on function public.admin_save_listing(uuid, jsonb, text[], jsonb, jsonb) from public, anon;
grant execute on function public.admin_save_listing(uuid, jsonb, text[], jsonb, jsonb) to authenticated;
