-- Téléphone : vérification en MODE DÉMO tant que le service SMS n'est pas branché.
-- À appliquer après 202611250004_verification_email.sql.
--
-- L'application accepte le code 000000 puis appelle student_confirm_phone_demo() : le numéro du
-- profil passe « vérifié » directement, sans décision de l'équipe.
--
-- ⚠ TEMPORAIRE : n'importe quel étudiant connecté peut ainsi marquer son numéro comme vérifié.
-- Quand l'API SMS sera prête, supprimer cette fonction et laisser le serveur vérifier le code :
--   drop function if exists public.student_confirm_phone_demo();

create or replace function public.student_confirm_phone_demo()
returns void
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
  update public.student_profiles set is_phone_verified = true, updated_at = now()
  where user_id = v_user and phone_number is not null;
  if not found then
    raise exception 'Ajoute d''abord ton numéro de téléphone dans les paramètres du compte.' using errcode = 'check_violation';
  end if;
end;
$$;

revoke execute on function public.student_confirm_phone_demo() from public, anon;
grant execute on function public.student_confirm_phone_demo() to authenticated;

notify pgrst, 'reload schema';
