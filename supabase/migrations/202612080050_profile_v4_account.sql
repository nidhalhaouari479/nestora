-- AlmaDwell · Profil V4 : préférences de notification, demandes de modification du nom,
-- changement de numéro avec vérification, changement d'e-mail par code, corrections demandées
-- par l'équipe. À appliquer après 202612080001_almadwell_brand.sql (aucune dépendance aux autres
-- migrations du 08/12). Idempotente : peut être rejouée.
--
-- 1. student_notification_preferences : « Suivi de mon logement » et « Actualités AlmaDwell ».
-- 2. student_name_change_requests : une fois l'identité transmise ou vérifiée, le nom n'est plus
--    modifié directement ; la demande est examinée par l'équipe (back-office « Vérifications »).
-- 3. student_profiles.pending_phone_number : le numéro actuel reste en place jusqu'à la
--    confirmation du nouveau (code SMS — MODE DÉMO tant que le service SMS n'est pas branché,
--    comme student_confirm_phone_demo de 202611250005).
-- 4. student_email_change_codes : code à 6 chiffres envoyé à la nouvelle adresse par le serveur
--    de l'application (clé service uniquement, aucune policy).
-- 5. Back-office : demander une correction d'un document déjà accepté, valider toutes les
--    soumissions d'un étudiant, lire le compte d'un étudiant.

-- ---------------------------------------------------------------------------
-- 1. Préférences de notification
-- ---------------------------------------------------------------------------
create table if not exists public.student_notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  housing_updates boolean not null default true,
  news boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.student_notification_preferences enable row level security;

drop policy if exists "Students read own notification preferences" on public.student_notification_preferences;
create policy "Students read own notification preferences" on public.student_notification_preferences
for select to authenticated using (auth.uid() = user_id or public.staff_has_permission('students.view'));

create or replace function public.student_notification_preferences()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_row public.student_notification_preferences;
begin
  if v_user is null then
    return null;
  end if;
  select * into v_row from public.student_notification_preferences where user_id = v_user;
  return jsonb_build_object(
    'housing_updates', coalesce(v_row.housing_updates, true),
    'news', coalesce(v_row.news, false),
    'updated_at', v_row.updated_at);
end;
$$;

create or replace function public.student_set_notification_preferences(p_housing_updates boolean, p_news boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  insert into public.student_notification_preferences (user_id, housing_updates, news, updated_at)
  values (v_user, coalesce(p_housing_updates, true), coalesce(p_news, false), now())
  on conflict (user_id) do update
    set housing_updates = excluded.housing_updates, news = excluded.news, updated_at = now();
  return public.student_notification_preferences();
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Demandes de modification du nom
-- ---------------------------------------------------------------------------
create table if not exists public.student_name_change_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  student_profile_id uuid not null references public.student_profiles(id) on delete cascade,
  current_first_name text,
  current_last_name text,
  first_name text not null check (length(first_name) between 2 and 60),
  last_name text not null check (length(last_name) between 2 and 60),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  review_note text check (review_note is null or length(review_note) <= 500),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewer_name text
);

create unique index if not exists student_name_change_one_pending on public.student_name_change_requests (user_id) where status = 'pending';
create index if not exists student_name_change_queue_idx on public.student_name_change_requests (status, created_at);

alter table public.student_name_change_requests enable row level security;

drop policy if exists "Students read own name change requests" on public.student_name_change_requests;
create policy "Students read own name change requests" on public.student_name_change_requests
for select to authenticated using (
  auth.uid() = user_id or public.staff_has_permission('verifications.manage') or public.staff_has_permission('students.view'));

create or replace function public.student_request_name_change(p_first_name text, p_last_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.student_profiles;
  v_first text := trim(regexp_replace(coalesce(p_first_name, ''), '\s+', ' ', 'g'));
  v_last text := trim(regexp_replace(coalesce(p_last_name, ''), '\s+', ' ', 'g'));
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into v_profile from public.student_profiles where user_id = v_user;
  if not found then
    raise exception 'Profil introuvable.' using errcode = 'no_data_found';
  end if;
  if length(v_first) not between 2 and 60 or length(v_last) not between 2 and 60 then
    raise exception 'Indiquez votre prénom et votre nom (2 à 60 caractères).' using errcode = 'check_violation';
  end if;
  if v_first = v_profile.first_name and v_last = v_profile.last_name then
    raise exception 'Ce nom est déjà celui de votre compte.' using errcode = 'check_violation';
  end if;

  update public.student_name_change_requests set status = 'cancelled'
  where user_id = v_user and status = 'pending';

  insert into public.student_name_change_requests (user_id, student_profile_id, current_first_name, current_last_name, first_name, last_name)
  values (v_user, v_profile.id, v_profile.first_name, v_profile.last_name, v_first, v_last)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.student_cancel_name_change()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  update public.student_name_change_requests set status = 'cancelled'
  where user_id = auth.uid() and status = 'pending';
end;
$$;

-- The name can be edited directly only while no identity document is waiting or accepted
-- (otherwise it must match the document: student_request_name_change). A student without a phone
-- number yet keeps it empty (the number is added through student_start_phone_change).
create or replace function public.student_update_profile(
  p_first_name text, p_last_name text, p_phone_number text, p_gender text, p_preferred_channel text, p_university_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.student_profiles;
  v_phone text := nullif(regexp_replace(coalesce(p_phone_number, ''), '\D', '', 'g'), '');
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into v_profile from public.student_profiles where user_id = v_user for update;
  if not found then
    raise exception 'Profil introuvable.' using errcode = 'no_data_found';
  end if;

  if length(trim(coalesce(p_first_name, ''))) < 2 or length(trim(coalesce(p_last_name, ''))) < 2 then
    raise exception 'Indique ton prénom et ton nom.' using errcode = 'check_violation';
  end if;
  if (trim(p_first_name) is distinct from v_profile.first_name or trim(p_last_name) is distinct from v_profile.last_name)
     and public.student_identity_ready(v_user) then
    raise exception 'name_change_requires_review' using errcode = 'check_violation',
      hint = 'Votre identité est transmise ou vérifiée : la modification du nom est examinée par l''équipe AlmaDwell.';
  end if;
  if v_phone is null and v_profile.phone_number is null then
    v_phone := null;
  elsif v_phone is null or v_phone !~ '^\d{8}$' then
    raise exception 'Le numéro de téléphone doit compter 8 chiffres.' using errcode = 'check_violation';
  end if;
  if p_gender is not null and p_gender not in ('female', 'male') then
    raise exception 'Genre invalide.' using errcode = 'check_violation';
  end if;
  if p_preferred_channel not in (select unnest(enum_range(null::public.auth_channel))::text) then
    raise exception 'Canal de contact invalide.' using errcode = 'check_violation';
  end if;
  if p_university_id is not null and not exists (select 1 from public.universities where id = p_university_id) then
    raise exception 'Faculté inconnue.' using errcode = 'check_violation';
  end if;
  if v_phone is not null and exists (select 1 from public.student_profiles where phone_country_code = v_profile.phone_country_code and phone_number = v_phone and id <> v_profile.id) then
    raise exception 'Ce numéro est déjà utilisé par un autre compte.' using errcode = 'unique_violation';
  end if;

  update public.student_profiles set
    first_name = trim(p_first_name),
    last_name = trim(p_last_name),
    phone_number = v_phone,
    is_phone_verified = case when v_phone is distinct from v_profile.phone_number then false else is_phone_verified end,
    gender = p_gender::public.student_gender,
    preferred_channel = p_preferred_channel::public.auth_channel,
    university_id = p_university_id
  where id = v_profile.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Changement de numéro : le nouveau numéro attend sa confirmation
-- ---------------------------------------------------------------------------
alter table public.student_profiles add column if not exists pending_phone_number text;
alter table public.student_profiles add column if not exists pending_phone_requested_at timestamptz;

create or replace function public.student_start_phone_change(p_phone_number text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.student_profiles;
  v_phone text := regexp_replace(coalesce(p_phone_number, ''), '\D', '', 'g');
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into v_profile from public.student_profiles where user_id = v_user for update;
  if not found then
    raise exception 'Profil introuvable.' using errcode = 'no_data_found';
  end if;
  if v_phone !~ '^\d{8}$' then
    raise exception 'Saisissez un numéro tunisien de 8 chiffres.' using errcode = 'check_violation';
  end if;
  if v_phone = v_profile.phone_number and v_profile.is_phone_verified then
    raise exception 'Ce numéro est déjà celui de votre compte.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.student_profiles where phone_country_code = v_profile.phone_country_code and phone_number = v_phone and id <> v_profile.id) then
    raise exception 'Ce numéro est déjà utilisé par un autre compte.' using errcode = 'unique_violation';
  end if;
  update public.student_profiles
  set pending_phone_number = v_phone, pending_phone_requested_at = now()
  where id = v_profile.id;
end;
$$;

-- ⚠ MODE DÉMO (comme student_confirm_phone_demo) : l'application vérifie le code 000000 avant
-- d'appeler cette fonction. Quand l'API SMS sera prête, le serveur vérifiera le code et cette
-- fonction devra être supprimée : drop function if exists public.student_confirm_phone_change_demo();
create or replace function public.student_confirm_phone_change_demo()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.student_profiles;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into v_profile from public.student_profiles where user_id = v_user for update;
  if not found or v_profile.pending_phone_number is null then
    raise exception 'Aucun nouveau numéro en attente de confirmation.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.student_profiles where phone_country_code = v_profile.phone_country_code and phone_number = v_profile.pending_phone_number and id <> v_profile.id) then
    raise exception 'Ce numéro est déjà utilisé par un autre compte.' using errcode = 'unique_violation';
  end if;
  update public.student_profiles
  set phone_number = v_profile.pending_phone_number, is_phone_verified = true,
      pending_phone_number = null, pending_phone_requested_at = null, updated_at = now()
  where id = v_profile.id;
end;
$$;

create or replace function public.student_cancel_phone_change()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  update public.student_profiles set pending_phone_number = null, pending_phone_requested_at = null
  where user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Changement d'e-mail : codes (lus et écrits par le serveur de l'application uniquement)
-- ---------------------------------------------------------------------------
create table if not exists public.student_email_change_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  new_email text not null,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.student_email_change_codes enable row level security;
-- No policy: only the service role (application server) reads and writes this table.

-- ---------------------------------------------------------------------------
-- 5. État du compte pour l'application
-- ---------------------------------------------------------------------------
create or replace function public.student_account_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.student_profiles;
  v_name public.student_name_change_requests;
  v_email public.student_email_change_codes;
begin
  if v_user is null then
    return null;
  end if;
  select * into v_profile from public.student_profiles where user_id = v_user;
  -- Waiting request, or the last decision of the past 30 days.
  select * into v_name from public.student_name_change_requests
  where user_id = v_user and (status = 'pending' or (status in ('approved', 'rejected') and reviewed_at > now() - interval '30 days'))
  order by (status = 'pending') desc, created_at desc limit 1;
  select * into v_email from public.student_email_change_codes where user_id = v_user and expires_at > now();

  return jsonb_build_object(
    'name_locked', public.student_identity_ready(v_user),
    'name_change', case when v_name.id is null then null else jsonb_build_object(
      'id', v_name.id, 'status', v_name.status, 'first_name', v_name.first_name, 'last_name', v_name.last_name,
      'created_at', v_name.created_at, 'reviewed_at', v_name.reviewed_at, 'review_note', v_name.review_note) end,
    'phone_change', case when v_profile.pending_phone_number is null then null else jsonb_build_object(
      'number', v_profile.phone_country_code || ' ' || v_profile.pending_phone_number,
      'requested_at', v_profile.pending_phone_requested_at) end,
    'email_change', case when v_email.user_id is null then null else jsonb_build_object(
      'address', v_email.new_email, 'expires_at', v_email.expires_at) end);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Back-office
-- ---------------------------------------------------------------------------
-- Name changes waiting (or decided) with the identity document on file.
create or replace function public.staff_name_change_requests(p_status text default 'pending')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.staff_has_permission('verifications.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'status', r.status, 'first_name', r.first_name, 'last_name', r.last_name,
      'current_first_name', coalesce(p.first_name, r.current_first_name), 'current_last_name', coalesce(p.last_name, r.current_last_name),
      'created_at', r.created_at, 'reviewed_at', r.reviewed_at, 'reviewer_name', r.reviewer_name, 'review_note', r.review_note,
      'student', jsonb_build_object('user_id', r.user_id, 'profile_id', p.id, 'email', p.email),
      'identity', public.verification_json(public.student_latest_verification(r.user_id, 'identity')))
      order by case when r.status = 'pending' then extract(epoch from r.created_at) else -extract(epoch from coalesce(r.reviewed_at, r.created_at)) end)
    from public.student_name_change_requests r
    left join public.student_profiles p on p.id = r.student_profile_id
    where r.status <> 'cancelled' and (coalesce(p_status, '') in ('', 'all') or r.status = p_status)
  ), '[]'::jsonb);
end;
$$;

create or replace function public.staff_review_name_change(p_id uuid, p_decision text, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_request public.student_name_change_requests;
  v_name text;
begin
  if not public.staff_has_permission('verifications.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Décision inconnue.' using errcode = 'check_violation';
  end if;
  if p_decision = 'rejected' and (v_note is null or length(v_note) < 8) then
    raise exception 'Indiquez le motif du refus (8 caractères minimum) : il est envoyé à l''étudiant.' using errcode = 'check_violation';
  end if;
  select full_name into v_name from public.staff_members where user_id = auth.uid();

  update public.student_name_change_requests
  set status = p_decision, review_note = left(v_note, 500), reviewed_at = now(), reviewed_by = auth.uid(), reviewer_name = v_name
  where id = p_id and status = 'pending'
  returning * into v_request;
  if v_request.id is null then
    raise exception 'Cette demande a déjà été traitée ou annulée.' using errcode = 'check_violation';
  end if;

  if p_decision = 'approved' then
    -- Logged in student_profile_changes as a staff change by the existing trigger.
    update public.student_profiles set first_name = v_request.first_name, last_name = v_request.last_name, updated_at = now()
    where id = v_request.student_profile_id;
    perform public.notify(v_request.user_id, 'verification_approved', 'Nom modifié',
      'Votre nom est maintenant ' || v_request.first_name || ' ' || v_request.last_name || coalesce(' · ' || v_note, ''),
      '/profil/informations', v_request.id);
  else
    perform public.notify(v_request.user_id, 'verification_rejected', 'Modification du nom refusée',
      v_note || ' · vos informations enregistrées restent inchangées', '/profil/informations', v_request.id);
  end if;
end;
$$;

-- « Demander une correction » on a document already accepted (e.g. the identity): the request goes
-- back to « refusé » with the reason, the student is notified and sends a new document.
create or replace function public.staff_request_verification_correction(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_name text;
begin
  if not public.staff_has_permission('verifications.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_note is null or length(v_note) < 8 then
    raise exception 'Indiquez ce qui doit être corrigé (8 caractères minimum) : le message est envoyé à l''étudiant.' using errcode = 'check_violation';
  end if;
  select full_name into v_name from public.staff_members where user_id = auth.uid();
  update public.student_verifications
  set status = 'rejected', review_note = left(v_note, 500), reviewed_at = now(), reviewed_by = auth.uid(), reviewer_name = v_name
  where id = p_id and status in ('approved', 'pending');
  if not found then
    raise exception 'Ce document a déjà été remplacé ou refusé.' using errcode = 'check_violation';
  end if;
end;
$$;

-- « Valider les soumissions / modifications » of one student: every document waiting + the name change.
create or replace function public.staff_approve_student_submissions(p_user uuid, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_documents integer := 0;
  v_names integer := 0;
begin
  if not public.staff_has_permission('verifications.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  for v_id in select id from public.student_verifications where user_id = p_user and status = 'pending' loop
    perform public.staff_review_verification(v_id, 'approved', p_note);
    v_documents := v_documents + 1;
  end loop;
  for v_id in select id from public.student_name_change_requests where user_id = p_user and status = 'pending' loop
    perform public.staff_review_name_change(v_id, 'approved', p_note);
    v_names := v_names + 1;
  end loop;
  return jsonb_build_object('documents', v_documents, 'name_changes', v_names);
end;
$$;

-- Account block of the student page: latest request of each step, waiting changes, preferences.
create or replace function public.staff_student_account(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.student_profiles;
  v_prefs public.student_notification_preferences;
  v_identity public.student_verifications;
  v_faculty public.student_verifications;
  v_photo public.student_verifications;
begin
  if not public.staff_has_permission('students.view') and not public.staff_has_permission('verifications.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_profile from public.student_profiles where user_id = p_user;
  select * into v_prefs from public.student_notification_preferences where user_id = p_user;
  v_identity := public.student_latest_verification(p_user, 'identity');
  v_faculty := public.student_latest_verification(p_user, 'faculty');
  v_photo := public.student_latest_verification(p_user, 'photo');
  return jsonb_build_object(
    'identity', case when v_identity.id is null then null else public.verification_json(v_identity) end,
    'faculty', case when v_faculty.id is null then null else public.verification_json(v_faculty) end,
    'photo', case when v_photo.id is null then null else public.verification_json(v_photo) end,
    'name_change', (select jsonb_build_object('id', r.id, 'first_name', r.first_name, 'last_name', r.last_name, 'created_at', r.created_at)
                    from public.student_name_change_requests r where r.user_id = p_user and r.status = 'pending' limit 1),
    'phone_change', case when v_profile.pending_phone_number is null then null else jsonb_build_object(
      'number', v_profile.phone_country_code || ' ' || v_profile.pending_phone_number, 'requested_at', v_profile.pending_phone_requested_at) end,
    'preferences', jsonb_build_object('housing_updates', coalesce(v_prefs.housing_updates, true), 'news', coalesce(v_prefs.news, false), 'updated_at', v_prefs.updated_at),
    'can_manage', public.staff_has_permission('verifications.manage'));
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Droits
-- ---------------------------------------------------------------------------
revoke execute on function public.student_notification_preferences() from public, anon;
revoke execute on function public.student_set_notification_preferences(boolean, boolean) from public, anon;
revoke execute on function public.student_request_name_change(text, text) from public, anon;
revoke execute on function public.student_cancel_name_change() from public, anon;
revoke execute on function public.student_update_profile(text, text, text, text, text, text) from public, anon;
revoke execute on function public.student_start_phone_change(text) from public, anon;
revoke execute on function public.student_confirm_phone_change_demo() from public, anon;
revoke execute on function public.student_cancel_phone_change() from public, anon;
revoke execute on function public.student_account_requests() from public, anon;
revoke execute on function public.staff_name_change_requests(text) from public, anon;
revoke execute on function public.staff_review_name_change(uuid, text, text) from public, anon;
revoke execute on function public.staff_request_verification_correction(uuid, text) from public, anon;
revoke execute on function public.staff_approve_student_submissions(uuid, text) from public, anon;
revoke execute on function public.staff_student_account(uuid) from public, anon;

grant execute on function public.student_notification_preferences() to authenticated;
grant execute on function public.student_set_notification_preferences(boolean, boolean) to authenticated;
grant execute on function public.student_request_name_change(text, text) to authenticated;
grant execute on function public.student_cancel_name_change() to authenticated;
grant execute on function public.student_update_profile(text, text, text, text, text, text) to authenticated;
grant execute on function public.student_start_phone_change(text) to authenticated;
grant execute on function public.student_confirm_phone_change_demo() to authenticated;
grant execute on function public.student_cancel_phone_change() to authenticated;
grant execute on function public.student_account_requests() to authenticated;
grant execute on function public.staff_name_change_requests(text) to authenticated;
grant execute on function public.staff_review_name_change(uuid, text, text) to authenticated;
grant execute on function public.staff_request_verification_correction(uuid, text) to authenticated;
grant execute on function public.staff_approve_student_submissions(uuid, text) to authenticated;
grant execute on function public.staff_student_account(uuid) to authenticated;

notify pgrst, 'reload schema';
