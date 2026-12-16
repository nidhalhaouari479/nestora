-- AlmaDwell · Backoffice : l'annuaire des étudiants n'affiche plus les comptes clients (propriétaires).
-- Depuis 202611030001, un compte client n'a plus de fiche étudiant, mais les comptes créés avant
-- (ou reliés à un compte existant) en gardent une. Comme pour l'équipe, on les exclut ici :
-- tout compte relié à un client (landlords.user_id) n'est pas un étudiant.
-- Les données ne sont pas supprimées.

-- ---------------------------------------------------------------------------
-- 1. Liste : même requête que 202610160002, plus l'exclusion des clients.
-- ---------------------------------------------------------------------------
create or replace function public.staff_list_students(
  p_search text default '',
  p_gender text default '',
  p_university text default '',
  p_verified text default ''
)
returns table (
  id uuid,
  user_id uuid,
  first_name text,
  last_name text,
  email text,
  phone_country_code text,
  phone_number text,
  gender public.student_gender,
  university_id text,
  university_name text,
  is_email_verified boolean,
  is_phone_verified boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  favorites_count integer,
  visits_count integer,
  holds_count integer,
  cases_count integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_term text := nullif(trim(coalesce(p_search, '')), '');
begin
  if not public.staff_has_permission('students.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    s.id, s.user_id, s.first_name, s.last_name, s.email, s.phone_country_code, s.phone_number, s.gender,
    s.university_id, u.name,
    s.is_email_verified or au.email_confirmed_at is not null,
    s.is_phone_verified,
    s.created_at, au.last_sign_in_at,
    (select count(*)::int from public.favorites f where f.user_id = s.user_id),
    (select count(*)::int from public.visit_requests v where v.student_id = s.user_id),
    (select count(*)::int from public.holds h where h.student_id = s.user_id),
    (select count(*)::int from public.rental_cases c where c.student_id = s.user_id)
  from public.student_profiles s
  left join auth.users au on au.id = s.user_id
  left join public.universities u on u.id = s.university_id
  where not exists (select 1 from public.staff_members m where m.user_id = s.user_id)
    and not exists (select 1 from public.landlords l where l.user_id = s.user_id)
    and coalesce(au.raw_app_meta_data ->> 'account_type', '') not in ('staff', 'landlord')
    and (v_term is null
      or (s.first_name || ' ' || s.last_name) ilike '%' || v_term || '%'
      or (s.last_name || ' ' || s.first_name) ilike '%' || v_term || '%'
      or s.email ilike '%' || v_term || '%'
      or coalesce(s.phone_number, '') ilike '%' || regexp_replace(v_term, '\D', '', 'g') || '%' and regexp_replace(v_term, '\D', '', 'g') <> '')
    and (coalesce(p_gender, '') = '' or s.gender::text = p_gender)
    and (coalesce(p_university, '') = '' or s.university_id = p_university)
    and (coalesce(p_verified, '') = ''
      or (p_verified = 'yes' and (s.is_email_verified or au.email_confirmed_at is not null))
      or (p_verified = 'no' and not (s.is_email_verified or au.email_confirmed_at is not null)))
  order by s.created_at desc
  limit 500;
end;
$$;

revoke execute on function public.staff_list_students(text, text, text, text) from public, anon;
grant execute on function public.staff_list_students(text, text, text, text) to authenticated;
