-- Vérification du profil : ajout de l'étape « E-mail » (5 étapes au lieu de 4).
-- À appliquer après 202611250003_student_verifications.sql.
--
-- L'e-mail est vérifié par le code envoyé à l'inscription (aucun document, aucune décision de
-- l'équipe). Il compte comme vérifié quand student_profiles.is_email_verified est vrai ou que le
-- compte Auth a confirmé son adresse.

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
  v_email_verified boolean;
  v_email text;
  v_done integer;
begin
  if v_user is null then
    return null;
  end if;
  select * into v_profile from public.student_profiles where user_id = v_user;
  select coalesce(v_profile.is_email_verified, false) or u.email_confirmed_at is not null, coalesce(v_profile.email, u.email)
  into v_email_verified, v_email
  from auth.users u where u.id = v_user;
  v_identity := public.student_latest_verification(v_user, 'identity');
  v_faculty := public.student_latest_verification(v_user, 'faculty');
  v_photo := public.student_latest_verification(v_user, 'photo');
  v_done := (v_identity.status is not distinct from 'approved')::int + (v_faculty.status is not distinct from 'approved')::int
          + (v_photo.status is not distinct from 'approved')::int + coalesce(v_profile.is_phone_verified, false)::int
          + coalesce(v_email_verified, false)::int;

  return jsonb_build_object(
    'identity', public.verification_json(v_identity),
    'faculty', public.verification_json(v_faculty),
    'photo', public.verification_json(v_photo),
    'photo_path', (select v.file_paths[1] from public.student_verifications v
                   where v.user_id = v_user and v.kind = 'photo' and v.status in ('pending', 'approved') order by v.submitted_at desc limit 1),
    'email', jsonb_build_object('verified', coalesce(v_email_verified, false), 'address', v_email),
    'phone', jsonb_build_object('verified', coalesce(v_profile.is_phone_verified, false),
                                'number', case when v_profile.phone_number is not null then v_profile.phone_country_code || ' ' || v_profile.phone_number end),
    'university_id', v_profile.university_id,
    'university_name', (select u.name from public.universities u where u.id = v_profile.university_id),
    'identity_ready', public.student_identity_ready(v_user),
    'done', v_done,
    'total', 5);
end;
$$;

revoke execute on function public.student_verification_status() from public, anon;
grant execute on function public.student_verification_status() to authenticated;

notify pgrst, 'reload schema';
