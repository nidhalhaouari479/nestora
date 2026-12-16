-- AlmaDwell · Vérification d'une maison, comme la maquette « Feature 02 » (après 202612120004).
-- 5 contrôles avant publication, contrôle terrain, décisions (approuver / demander une précision / rejeter /
-- réexaminer), publication avec ses 3 conditions et historique jamais effacé.
-- La table listings n'a pas de règle RLS d'écriture pour l'équipe : tout passe par ces fonctions
-- (security definer), qui vérifient la permission properties.manage.

-- ---------------------------------------------------------------------------
-- 1. Contrôles et contrôle terrain sur la fiche maison (pas de second registre)
-- ---------------------------------------------------------------------------
alter table public.listings
  add column if not exists review_checks jsonb not null default '{}'::jsonb,
  add column if not exists inspection_by text,
  add column if not exists inspection_date date,
  add column if not exists inspection_notes text;

-- Maisons déjà approuvées (en ligne avant cette fonctionnalité) : leurs contrôles sont considérés comme faits.
update public.listings
set review_checks = '{"address": true, "details": true, "photos": true, "terms": true, "physical": true}'::jsonb
where verification_status = 'approved' and review_checks = '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- 2. Historique de vérification (lecture équipe ; écriture par les fonctions seulement)
-- ---------------------------------------------------------------------------
create table if not exists public.listing_verification_events (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  tone text not null default 'wait' check (tone in ('ok', 'wait', 'bad')),
  title text not null,
  detail text not null default '',
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text,
  created_at timestamptz not null default now()
);
create index if not exists listing_verification_events_listing_idx on public.listing_verification_events (listing_id, created_at desc);

alter table public.listing_verification_events enable row level security;
drop policy if exists "Staff read house verification history" on public.listing_verification_events;
create policy "Staff read house verification history" on public.listing_verification_events
for select to authenticated using (public.staff_has_permission('properties.view'));

create or replace function public.log_listing_verification(p_listing uuid, p_tone text, p_title text, p_detail text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.listing_verification_events (listing_id, tone, title, detail, actor_id, actor_name)
  values (p_listing, p_tone, p_title, coalesce(p_detail, ''), auth.uid(), (select full_name from public.staff_members where user_id = auth.uid()));
$$;
revoke execute on function public.log_listing_verification(uuid, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Ce qui manque pour cocher un contrôle (null = rien ne manque)
-- ---------------------------------------------------------------------------
create or replace function public.listing_check_missing(p_id uuid, p_key text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  l public.listings;
begin
  select * into l from public.listings where id = p_id;
  if not found then return 'Maison introuvable.'; end if;
  return case p_key
    when 'address' then case when coalesce(trim(l.neighborhood), '') = '' or coalesce(trim(l.city), '') = '' then 'Renseigne d’abord le quartier et la ville de la maison.' end
    when 'details' then case when coalesce(trim(l.title), '') = '' then 'Complète d’abord le titre et le type du logement.' end
    when 'photos' then case when not exists (select 1 from public.listing_photos p where p.listing_id = p_id) then 'La fiche ne contient aucune photo.' end
    when 'terms' then case when coalesce(l.capacity, 0) < 1 or coalesce(l.price_tnd, 0) <= 0 then 'Complète la capacité et le loyer de la maison.' end
    when 'physical' then case when coalesce(trim(l.inspection_by), '') = '' or l.inspection_date is null or coalesce(trim(l.inspection_notes), '') = '' then 'Enregistre d’abord le contrôle terrain du logement.' end
    else 'Contrôle inconnu.'
  end;
end;
$$;
revoke execute on function public.listing_check_missing(uuid, text) from public, anon;
grant execute on function public.listing_check_missing(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Cocher / décocher un contrôle (vérification en attente uniquement)
-- ---------------------------------------------------------------------------
create or replace function public.staff_listing_set_check(p_id uuid, p_key text, p_value boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_missing text;
begin
  if not public.staff_has_permission('properties.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key not in ('address', 'details', 'photos', 'terms', 'physical') then raise exception 'Contrôle inconnu.' using errcode = 'check_violation'; end if;
  select verification_status into v_status from public.listings where id = p_id;
  if not found then raise exception 'Maison introuvable.' using errcode = 'no_data_found'; end if;
  if v_status <> 'pending' then raise exception 'Pour modifier ces contrôles, utilise « Réexaminer la maison ».' using errcode = 'check_violation'; end if;
  if p_value then
    v_missing := public.listing_check_missing(p_id, p_key);
    if v_missing is not null then raise exception '%', v_missing using errcode = 'check_violation'; end if;
  end if;
  update public.listings set review_checks = jsonb_set(review_checks, array[p_key], to_jsonb(p_value)) where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Contrôle terrain : contrôleur, date, note → coche « Contrôle physique »
-- ---------------------------------------------------------------------------
create or replace function public.staff_listing_save_inspection(p_id uuid, p_by text, p_date date, p_notes text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if not public.staff_has_permission('properties.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(trim(p_by), '') = '' or p_date is null or coalesce(trim(p_notes), '') = '' then
    raise exception 'Contrôleur, date et note sont obligatoires.' using errcode = 'check_violation';
  end if;
  if p_date > (now() at time zone 'Africa/Tunis')::date then raise exception 'La date du contrôle ne peut pas être dans le futur.' using errcode = 'check_violation'; end if;
  select verification_status into v_status from public.listings where id = p_id;
  if not found then raise exception 'Maison introuvable.' using errcode = 'no_data_found'; end if;
  if v_status <> 'pending' then raise exception 'Pour modifier le contrôle terrain, utilise « Réexaminer la maison ».' using errcode = 'check_violation'; end if;

  update public.listings set inspection_by = trim(p_by), inspection_date = p_date, inspection_notes = trim(p_notes),
    review_checks = jsonb_set(review_checks, '{physical}', 'true'::jsonb)
  where id = p_id;
  perform public.log_listing_verification(p_id, 'ok', 'Contrôle terrain enregistré', to_char(p_date, 'DD/MM/YYYY') || ' · ' || trim(p_by) || ' · ' || trim(p_notes));
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Décision : approve | clarify | reject | reopen
-- ---------------------------------------------------------------------------
create or replace function public.staff_listing_review(p_id uuid, p_decision text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.listings;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_key text;
begin
  if not public.staff_has_permission('properties.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into l from public.listings where id = p_id for update;
  if not found then raise exception 'Maison introuvable.' using errcode = 'no_data_found'; end if;

  if p_decision = 'reopen' then
    if l.verification_status = 'pending' then raise exception 'La maison est déjà en cours de vérification.' using errcode = 'check_violation'; end if;
    -- Back to pending: a published house is unpublished by enforce_listing_verification().
    update public.listings set verification_status = 'pending', verification_note = null,
      verification_updated_at = now(), verification_updated_by = auth.uid() where id = p_id;
    perform public.log_listing_verification(p_id, 'wait', 'Maison réexaminée',
      case when l.status = 'published' then 'Nouvelle revue ouverte : la maison a été dépubliée.' else 'Nouvelle revue ouverte.' end);
    return;
  end if;

  if l.verification_status <> 'pending' then raise exception 'Cette décision est déjà prise : utilise « Réexaminer la maison ».' using errcode = 'check_violation'; end if;

  if p_decision = 'approve' then
    foreach v_key in array array['address', 'details', 'photos', 'terms', 'physical'] loop
      if coalesce((l.review_checks ->> v_key)::boolean, false) is not true then
        raise exception 'Valide les 5 contrôles avant d’approuver la maison.' using errcode = 'check_violation';
      end if;
    end loop;
    update public.listings set verification_status = 'approved', verification_note = null,
      verification_updated_at = now(), verification_updated_by = auth.uid() where id = p_id;
    perform public.log_listing_verification(p_id, 'ok', 'Vérification approuvée', '5 contrôles validés.' || coalesce(' ' || v_note, ''));
  elsif p_decision = 'clarify' then
    if v_note is null then raise exception 'Précise la question à poser.' using errcode = 'check_violation'; end if;
    update public.listings set verification_note = v_note, verification_updated_at = now(), verification_updated_by = auth.uid() where id = p_id;
    perform public.log_listing_verification(p_id, 'wait', 'Précision demandée', v_note);
  elsif p_decision = 'reject' then
    if v_note is null then raise exception 'Le motif du rejet est obligatoire.' using errcode = 'check_violation'; end if;
    update public.listings set verification_status = 'rejected', verification_note = v_note,
      verification_updated_at = now(), verification_updated_by = auth.uid() where id = p_id;
    perform public.log_listing_verification(p_id, 'bad', 'Vérification rejetée', v_note);
  else
    raise exception 'Décision inconnue.' using errcode = 'check_violation';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Publication : maison approuvée + propriétaire approuvé + au moins une place réservable
-- ---------------------------------------------------------------------------
create or replace function public.staff_listing_publish(p_id uuid, p_publish boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.listings;
  v_landlord_ok boolean;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not public.staff_has_permission('properties.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into l from public.listings where id = p_id for update;
  if not found then raise exception 'Maison introuvable.' using errcode = 'no_data_found'; end if;

  if p_publish then
    if l.status = 'published' then return; end if;
    select coalesce(d.is_active and d.verification_status = 'approved', false) into v_landlord_ok from public.landlords d where d.id = l.landlord_id;
    if l.verification_status <> 'approved' then raise exception 'La vérification de la maison doit être approuvée.' using errcode = 'check_violation'; end if;
    if not coalesce(v_landlord_ok, false) then raise exception 'Le propriétaire est absent ou non approuvé (fiche client).' using errcode = 'check_violation'; end if;
    if coalesce(l.capacity, 0) < 1 or coalesce(l.available_places, 0) < 1 then raise exception 'Aucune place disponible à publier.' using errcode = 'check_violation'; end if;
    update public.listings set status = 'published' where id = p_id;
    perform public.log_listing_verification(p_id, 'ok', 'Maison publiée', 'Statut publié après validation de tous les prérequis.');
  else
    if l.status <> 'published' then return; end if;
    if v_reason is null then raise exception 'Le motif du retrait est obligatoire.' using errcode = 'check_violation'; end if;
    update public.listings set status = 'draft' where id = p_id;
    perform public.log_listing_verification(p_id, 'bad', 'Maison dépubliée', v_reason);
  end if;
end;
$$;

revoke execute on function public.staff_listing_set_check(uuid, text, boolean) from public, anon;
revoke execute on function public.staff_listing_save_inspection(uuid, text, date, text) from public, anon;
revoke execute on function public.staff_listing_review(uuid, text, text) from public, anon;
revoke execute on function public.staff_listing_publish(uuid, boolean, text) from public, anon;
grant execute on function public.staff_listing_set_check(uuid, text, boolean) to authenticated;
grant execute on function public.staff_listing_save_inspection(uuid, text, date, text) to authenticated;
grant execute on function public.staff_listing_review(uuid, text, text) to authenticated;
grant execute on function public.staff_listing_publish(uuid, boolean, text) to authenticated;
