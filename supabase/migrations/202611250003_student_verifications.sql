-- Nestora · Vérification du profil étudiant.
-- À appliquer après 202611250002_wallets_backoffice.sql.
--
-- Quatre étapes, affichées dans le profil (cercle de progression) :
--   • photo de profil       (facultative)  : une image ;
--   • identité              (obligatoire pour demander une visite ou louer) : numéro + CIN recto/verso,
--                                            ou numéro + page photo du passeport ;
--   • téléphone             (facultative)  : code SMS — service pas encore branché, côté application seulement ;
--   • faculté               (facultative)  : attestation d'inscription ou carte étudiant.
-- Chaque document envoyé est « En attente » jusqu'à la décision de l'équipe (backoffice
-- « Demandes de vérification »). Un refus porte un motif, envoyé à l'étudiant en notification ;
-- il peut alors renvoyer un document. Une demande d'identité en attente ou acceptée suffit pour
-- demander une visite ou faire un Instant Booking (la décision de l'équipe peut venir ensuite).

-- ---------------------------------------------------------------------------
-- 1. Schéma
-- ---------------------------------------------------------------------------
create table if not exists public.student_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('identity', 'faculty', 'photo')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'replaced')),
  document_type text not null check (document_type in ('cin', 'passport', 'enrollment_certificate', 'student_card', 'photo')),
  document_number text check (document_number is null or document_number ~ '^[A-Z0-9]{6,12}$'),
  university_id text references public.universities(id) on delete set null,
  file_paths text[] not null check (cardinality(file_paths) between 1 and 2),
  submitted_at timestamptz not null default now(),
  review_note text check (review_note is null or length(review_note) <= 500),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewer_name text,
  constraint student_verifications_document_kind check (
    (kind = 'identity' and document_type in ('cin', 'passport') and document_number is not null)
    or (kind = 'faculty' and document_type in ('enrollment_certificate', 'student_card'))
    or (kind = 'photo' and document_type = 'photo'))
);

-- One request waiting per step; the history stays.
create unique index if not exists student_verifications_one_pending on public.student_verifications (user_id, kind) where status = 'pending';
create index if not exists student_verifications_queue_idx on public.student_verifications (status, submitted_at);
create index if not exists student_verifications_user_idx on public.student_verifications (user_id, kind, submitted_at desc);

insert into public.staff_role_permissions (role, permission) values ('super_admin', 'verifications.manage')
on conflict do nothing;

alter table public.student_verifications enable row level security;

drop policy if exists "Students read own verifications" on public.student_verifications;
create policy "Students read own verifications" on public.student_verifications
for select to authenticated using (
  auth.uid() = user_id or public.staff_has_permission('verifications.manage') or public.staff_has_permission('students.view'));

-- Private documents: each student uploads into and reads from their own folder only.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('student-documents', 'student-documents', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
    on conflict (id) do nothing;

    execute 'drop policy if exists "Students upload own documents" on storage.objects';
    execute $p$create policy "Students upload own documents" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'student-documents' and (storage.foldername(name))[1] = auth.uid()::text)$p$;

    execute 'drop policy if exists "Students read own documents" on storage.objects';
    execute $p$create policy "Students read own documents" on storage.objects
      for select to authenticated
      using (bucket_id = 'student-documents' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. État des étapes
-- ---------------------------------------------------------------------------

-- Latest request of a step (replaced ones are ignored).
create or replace function public.student_latest_verification(p_user uuid, p_kind text)
returns public.student_verifications
language sql
stable
security definer
set search_path = public
as $$
  select * from public.student_verifications
  where user_id = p_user and kind = p_kind and status <> 'replaced'
  order by submitted_at desc limit 1;
$$;

-- Identity sent (waiting or accepted): required to request a visit or rent.
create or replace function public.student_identity_ready(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((public.student_latest_verification(p_user, 'identity')).status in ('pending', 'approved'), false);
$$;

revoke execute on function public.student_latest_verification(uuid, text) from public, anon, authenticated;
revoke execute on function public.student_identity_ready(uuid) from public, anon, authenticated;

create or replace function public.verification_json(v public.student_verifications)
returns jsonb
language sql
stable
as $$
  select case when v.id is null then null else jsonb_build_object(
    'id', v.id, 'status', v.status, 'document_type', v.document_type, 'document_number', v.document_number,
    'file_paths', to_jsonb(v.file_paths), 'submitted_at', v.submitted_at, 'review_note', v.review_note, 'reviewed_at', v.reviewed_at,
    'university_name', (select u.name from public.universities u where u.id = v.university_id)) end;
$$;

-- Everything the profile needs to draw the progress ring and the four steps.
create or replace function public.student_verification_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.student_profiles;
  v_identity public.student_verifications;
  v_faculty public.student_verifications;
  v_photo public.student_verifications;
  v_done integer;
begin
  if v_user is null then
    return null;
  end if;
  select * into v_profile from public.student_profiles where user_id = v_user;
  v_identity := public.student_latest_verification(v_user, 'identity');
  v_faculty := public.student_latest_verification(v_user, 'faculty');
  v_photo := public.student_latest_verification(v_user, 'photo');
  v_done := (v_identity.status is not distinct from 'approved')::int + (v_faculty.status is not distinct from 'approved')::int
          + (v_photo.status is not distinct from 'approved')::int + coalesce(v_profile.is_phone_verified, false)::int;

  return jsonb_build_object(
    'identity', public.verification_json(v_identity),
    'faculty', public.verification_json(v_faculty),
    'photo', public.verification_json(v_photo),
    -- Photo shown on the profile: the latest one not refused (waiting or accepted).
    'photo_path', (select v.file_paths[1] from public.student_verifications v
                   where v.user_id = v_user and v.kind = 'photo' and v.status in ('pending', 'approved') order by v.submitted_at desc limit 1),
    'phone', jsonb_build_object('verified', coalesce(v_profile.is_phone_verified, false),
                                'number', case when v_profile.phone_number is not null then v_profile.phone_country_code || ' ' || v_profile.phone_number end),
    'university_id', v_profile.university_id,
    'university_name', (select u.name from public.universities u where u.id = v_profile.university_id),
    'identity_ready', public.student_identity_ready(v_user),
    'done', v_done,
    'total', 4);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Envoi par l'étudiant
-- ---------------------------------------------------------------------------
create or replace function public.student_submit_verification(p_kind text, p_document_type text, p_document_number text, p_paths text[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_number text := nullif(upper(regexp_replace(coalesce(p_document_number, ''), '[^A-Za-z0-9]', '', 'g')), '');
  v_latest public.student_verifications;
  v_university text;
  v_count integer := coalesce(cardinality(p_paths), 0);
  v_path text;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_kind not in ('identity', 'faculty', 'photo') then
    raise exception 'Étape inconnue.' using errcode = 'check_violation';
  end if;

  foreach v_path in array coalesce(p_paths, '{}') loop
    if split_part(v_path, '/', 1) <> v_user::text then
      raise exception 'Ajoute tes documents depuis l''application.' using errcode = 'check_violation';
    end if;
  end loop;

  v_latest := public.student_latest_verification(v_user, p_kind);

  if p_kind = 'identity' then
    if v_latest.status = 'approved' then
      raise exception 'Ton identité est déjà vérifiée.' using errcode = 'check_violation';
    end if;
    if p_document_type = 'cin' then
      if v_number is null or v_number !~ '^[0-9]{8}$' then
        raise exception 'Le numéro de carte d''identité compte 8 chiffres.' using errcode = 'check_violation';
      end if;
      if v_count <> 2 then
        raise exception 'Ajoute le recto et le verso de ta carte d''identité.' using errcode = 'check_violation';
      end if;
    elsif p_document_type = 'passport' then
      if v_number is null or v_number !~ '^[A-Z0-9]{6,12}$' then
        raise exception 'Numéro de passeport invalide (6 à 12 lettres ou chiffres).' using errcode = 'check_violation';
      end if;
      if v_count <> 1 then
        raise exception 'Ajoute la page photo de ton passeport.' using errcode = 'check_violation';
      end if;
    else
      raise exception 'Choisis la carte d''identité ou le passeport.' using errcode = 'check_violation';
    end if;
  elsif p_kind = 'faculty' then
    if p_document_type not in ('enrollment_certificate', 'student_card') then
      raise exception 'Choisis l''attestation d''inscription ou la carte étudiant.' using errcode = 'check_violation';
    end if;
    if v_count not between 1 and 2 then
      raise exception 'Ajoute ton document (1 ou 2 fichiers).' using errcode = 'check_violation';
    end if;
    select university_id into v_university from public.student_profiles where user_id = v_user;
    if v_university is null then
      raise exception 'Choisis d''abord ta faculté dans les paramètres du compte.' using errcode = 'check_violation';
    end if;
    v_number := null;
  else
    if v_count <> 1 then
      raise exception 'Ajoute une photo.' using errcode = 'check_violation';
    end if;
    p_document_type := 'photo';
    v_number := null;
  end if;

  -- A new document replaces the one still waiting for this step.
  update public.student_verifications set status = 'replaced'
  where user_id = v_user and kind = p_kind and status = 'pending';

  insert into public.student_verifications (user_id, kind, document_type, document_number, university_id, file_paths)
  values (v_user, p_kind, p_document_type, v_number, v_university, p_paths)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Identité obligatoire pour demander une visite ou louer
-- ---------------------------------------------------------------------------
-- Only when the student acts for themselves (the team can still create a request for them).
create or replace function public.require_student_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.student_id is not null and new.student_id = auth.uid() and not public.student_identity_ready(new.student_id) then
    raise exception 'identity_required' using errcode = 'check_violation',
      hint = 'Vérifie ton identité (carte d''identité ou passeport) avant de demander une visite ou de louer.';
  end if;
  return new;
end;
$$;

drop trigger if exists visit_requests_require_identity on public.visit_requests;
create trigger visit_requests_require_identity
before insert on public.visit_requests
for each row execute function public.require_student_identity();

drop trigger if exists rental_cases_require_identity on public.rental_cases;
create trigger rental_cases_require_identity
before insert on public.rental_cases
for each row execute function public.require_student_identity();

-- ---------------------------------------------------------------------------
-- 5. Décision de l'équipe + notification
-- ---------------------------------------------------------------------------
alter type public.notification_type add value if not exists 'verification_approved';
alter type public.notification_type add value if not exists 'verification_rejected';

create or replace function public.verification_kind_label(p_kind text)
returns text language sql immutable as $$
  select case p_kind when 'identity' then 'Identité' when 'faculty' then 'Faculté' when 'photo' then 'Photo de profil' else p_kind end;
$$;

create or replace function public.staff_review_verification(p_id uuid, p_decision text, p_note text)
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
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Décision inconnue.' using errcode = 'check_violation';
  end if;
  if p_decision = 'rejected' and (v_note is null or length(v_note) < 8) then
    raise exception 'Indique le motif du refus (8 caractères minimum) : il est envoyé à l''étudiant.' using errcode = 'check_violation';
  end if;
  select full_name into v_name from public.staff_members where user_id = auth.uid();

  update public.student_verifications
  set status = p_decision, review_note = left(v_note, 500), reviewed_at = now(), reviewed_by = auth.uid(), reviewer_name = v_name
  where id = p_id and status = 'pending';
  if not found then
    raise exception 'Cette demande a déjà été traitée ou remplacée par un nouveau document.' using errcode = 'check_violation';
  end if;
end;
$$;

create or replace function public.notify_verification_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_label text := public.verification_kind_label(new.kind);
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'approved' then
    perform public.notify(new.user_id, 'verification_approved', v_label || ' vérifiée',
      case new.kind when 'identity' then 'Ton identité est confirmée par l''équipe Nestora'
                    when 'faculty' then 'Ton inscription à la faculté est confirmée'
                    else 'Ta photo de profil est validée' end
        || coalesce(' · ' || new.review_note, ''),
      '/profil/verification', new.id);
  elsif new.status = 'rejected' then
    perform public.notify(new.user_id, 'verification_rejected', v_label || ' · document refusé',
      coalesce(new.review_note, 'Document refusé') || ' · envoie un nouveau document depuis ton profil',
      '/profil/verification', new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists student_verifications_notify on public.student_verifications;
create trigger student_verifications_notify
after update of status on public.student_verifications
for each row execute function public.notify_verification_review();

-- ---------------------------------------------------------------------------
-- 6. Backoffice : file des demandes
-- ---------------------------------------------------------------------------
create or replace function public.staff_verification_requests(p_status text default 'pending', p_kind text default '', p_search text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_term text := nullif(trim(coalesce(p_search, '')), '');
begin
  if not public.staff_has_permission('verifications.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'counts', (select jsonb_build_object(
      'pending', count(*) filter (where status = 'pending'),
      'approved', count(*) filter (where status = 'approved'),
      'rejected', count(*) filter (where status = 'rejected'),
      'all', count(*) filter (where status <> 'replaced'))
      from public.student_verifications),
    'items', coalesce((
      select jsonb_agg(x.item order by x.sort_key)
      from (
        select jsonb_build_object(
          'id', v.id, 'kind', v.kind, 'status', v.status, 'document_type', v.document_type, 'document_number', v.document_number,
          'file_paths', to_jsonb(v.file_paths), 'submitted_at', v.submitted_at,
          'review_note', v.review_note, 'reviewed_at', v.reviewed_at, 'reviewer_name', v.reviewer_name,
          'university_name', (select u.name from public.universities u where u.id = v.university_id),
          'previous_rejections', (select count(*) from public.student_verifications o
                                  where o.user_id = v.user_id and o.kind = v.kind and o.status = 'rejected' and o.id <> v.id),
          'student', jsonb_build_object(
            'user_id', v.user_id, 'profile_id', p.id,
            'name', nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
            'email', coalesce(p.email, au.email),
            'phone', case when p.phone_number is not null then p.phone_country_code || ' ' || p.phone_number end,
            'phone_verified', coalesce(p.is_phone_verified, false),
            'university_name', (select u.name from public.universities u where u.id = p.university_id))) as item,
          -- Waiting: oldest first. Decided: most recent first.
          case when v.status = 'pending' then extract(epoch from v.submitted_at) else -extract(epoch from coalesce(v.reviewed_at, v.submitted_at)) end as sort_key
        from public.student_verifications v
        left join public.student_profiles p on p.user_id = v.user_id
        left join auth.users au on au.id = v.user_id
        where v.status <> 'replaced'
          and (coalesce(p_status, '') in ('', 'all') or v.status = p_status)
          and (coalesce(p_kind, '') = '' or v.kind = p_kind)
          and (v_term is null
               or coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '') ilike '%' || v_term || '%'
               or coalesce(p.email, au.email, '') ilike '%' || v_term || '%'
               or coalesce(p.phone_number, '') ilike '%' || v_term || '%'
               or coalesce(v.document_number, '') ilike '%' || v_term || '%')
        limit 500
      ) x), '[]'::jsonb));
end;
$$;

revoke execute on function public.student_verification_status() from public, anon;
revoke execute on function public.student_submit_verification(text, text, text, text[]) from public, anon;
revoke execute on function public.staff_review_verification(uuid, text, text) from public, anon;
revoke execute on function public.staff_verification_requests(text, text, text) from public, anon;

grant execute on function public.student_verification_status() to authenticated;
grant execute on function public.student_submit_verification(text, text, text, text[]) to authenticated;
grant execute on function public.staff_review_verification(uuid, text, text) to authenticated;
grant execute on function public.staff_verification_requests(text, text, text) to authenticated;

notify pgrst, 'reload schema';
