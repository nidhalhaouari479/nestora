-- Nestora · Profil étudiant : modification des coordonnées + historique des changements.
-- À appliquer après 202611090003_rules_and_settings.sql.
--
-- • L'étudiant modifie nom, prénom, téléphone, genre, canal préféré et faculté via
--   student_update_profile(). L'e-mail ne peut pas être modifié par l'étudiant.
-- • Un nouveau numéro de téléphone repasse en « non vérifié ».
-- • Chaque changement (profil ou mot de passe) est enregistré dans student_profile_changes,
--   quel que soit le chemin (application, backoffice, SQL) : triggers sur student_profiles
--   et sur auth.users (mot de passe — jamais la valeur, seulement la date).
-- • Le backoffice lit l'historique (staff_student_profile_changes, permission students.view).

-- ---------------------------------------------------------------------------
-- 1. Historique
-- ---------------------------------------------------------------------------
create table if not exists public.student_profile_changes (
  id uuid primary key default gen_random_uuid(),
  student_profile_id uuid not null references public.student_profiles(id) on delete cascade,
  field text not null,
  old_value text,
  new_value text,
  changed_by uuid references auth.users(id) on delete set null,
  changed_by_role text not null default 'student' check (changed_by_role in ('student', 'staff', 'system')),
  created_at timestamptz not null default now()
);

create index if not exists student_profile_changes_profile_idx on public.student_profile_changes (student_profile_id, created_at desc);

alter table public.student_profile_changes enable row level security;

drop policy if exists "Staff read profile changes" on public.student_profile_changes;
create policy "Staff read profile changes" on public.student_profile_changes
for select to authenticated using (public.staff_has_permission('students.view'));

-- Who made the change: the student, a staff member, or the system (no session).
create or replace function public.profile_change_actor(p_owner uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then 'system'
    when auth.uid() = p_owner then 'student'
    when exists (select 1 from public.staff_members m where m.user_id = auth.uid()) then 'staff'
    else 'system'
  end;
$$;

create or replace function public.log_student_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := public.profile_change_actor(new.user_id);
begin
  -- The student cannot change the e-mail of the account.
  if v_role = 'student' and new.email is distinct from old.email then
    raise exception 'L’adresse e-mail ne peut pas être modifiée.' using errcode = 'check_violation';
  end if;

  insert into public.student_profile_changes (student_profile_id, field, old_value, new_value, changed_by, changed_by_role)
  select new.id, c.field, c.old_value, c.new_value, auth.uid(), v_role
  from (values
    ('first_name', old.first_name, new.first_name),
    ('last_name', old.last_name, new.last_name),
    ('phone', old.phone_country_code || ' ' || coalesce(old.phone_number, ''), new.phone_country_code || ' ' || coalesce(new.phone_number, '')),
    ('gender', old.gender::text, new.gender::text),
    ('preferred_channel', old.preferred_channel::text, new.preferred_channel::text),
    ('university_id', old.university_id, new.university_id),
    ('email', old.email, new.email)
  ) as c(field, old_value, new_value)
  where c.old_value is distinct from c.new_value;
  return new;
end;
$$;

drop trigger if exists student_profiles_log_changes on public.student_profiles;
create trigger student_profiles_log_changes
before update on public.student_profiles
for each row execute function public.log_student_profile_changes();

-- Password changes (value never stored).
create or replace function public.log_student_password_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    insert into public.student_profile_changes (student_profile_id, field, changed_by, changed_by_role)
    select p.id, 'password', auth.uid(), public.profile_change_actor(new.id)
    from public.student_profiles p where p.user_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists auth_users_log_password_change on auth.users;
create trigger auth_users_log_password_change
after update of encrypted_password on auth.users
for each row execute function public.log_student_password_change();

-- ---------------------------------------------------------------------------
-- 2. Modification par l'étudiant
-- ---------------------------------------------------------------------------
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
  if v_phone is null or v_phone !~ '^\d{8}$' then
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
  if exists (select 1 from public.student_profiles where phone_country_code = v_profile.phone_country_code and phone_number = v_phone and id <> v_profile.id) then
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

revoke execute on function public.student_update_profile(text, text, text, text, text, text) from public, anon;
grant execute on function public.student_update_profile(text, text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Lecture par le backoffice
-- ---------------------------------------------------------------------------
create or replace function public.staff_student_profile_changes(p_profile_id uuid)
returns table (id uuid, field text, old_value text, new_value text, changed_by_role text, changed_by_name text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.staff_has_permission('students.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select c.id, c.field, c.old_value, c.new_value, c.changed_by_role,
         coalesce(m.full_name, case when c.changed_by_role = 'student' then 'L’étudiant' else null end),
         c.created_at
  from public.student_profile_changes c
  left join public.staff_members m on m.user_id = c.changed_by
  where c.student_profile_id = p_profile_id
  order by c.created_at desc
  limit 200;
end;
$$;

revoke execute on function public.staff_student_profile_changes(uuid) from public, anon;
grant execute on function public.staff_student_profile_changes(uuid) to authenticated;

notify pgrst, 'reload schema';
