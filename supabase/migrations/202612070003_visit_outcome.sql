-- Nestora · Résultat d'une visite effectuée (backoffice, bouton « Visite effectuée »).
-- À appliquer après 202612070002_student_reschedule_visit.sql.
--
-- L'équipe indique ce que l'étudiant a décidé après la visite :
--   • declined : il élimine la maison, il ne veut pas la louer ;
--   • thinking : il prend le temps de réfléchir (le résultat pourra être mis à jour plus tard) ;
--   • booked   : il confirme la location. Montant de réservation obligatoire, reçu facultatif.
--                Un dossier de location (« Paiement à vérifier ») et un paiement de réservation sont créés :
--                ils suivent ensuite le circuit habituel (Paiements de réservation → contrat → emménagement).
-- Une note facultative peut accompagner les trois cas.

alter table public.visit_requests
  add column if not exists outcome text check (outcome is null or outcome in ('declined', 'thinking', 'booked')),
  add column if not exists outcome_note text check (outcome_note is null or length(outcome_note) <= 1000),
  add column if not exists outcome_amount_tnd integer check (outcome_amount_tnd is null or outcome_amount_tnd > 0),
  add column if not exists outcome_case_id uuid references public.rental_cases(id) on delete set null,
  add column if not exists outcome_at timestamptz,
  add column if not exists outcome_by uuid references auth.users(id) on delete set null;

-- Confirmed visit → completed with its outcome, or update of a "thinking" outcome.
create or replace function public.staff_complete_visit_outcome(
  p_id uuid, p_outcome text, p_note text default null, p_amount integer default null, p_proof_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visit public.visit_requests;
  v_name text;
  v_case_id uuid;
  v_case_ref text;
  v_payment_ref text;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.staff_has_permission('visits.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_outcome is null or p_outcome not in ('declined', 'thinking', 'booked') then
    raise exception 'Choisis le résultat de la visite.' using errcode = 'check_violation';
  end if;
  if v_note is not null and length(v_note) > 1000 then
    raise exception 'La note est trop longue (1 000 caractères maximum).' using errcode = 'check_violation';
  end if;

  select * into v_visit from public.visit_requests where id = p_id for update;
  if not found then
    raise exception 'Visite introuvable.' using errcode = 'no_data_found';
  end if;
  if not (v_visit.status = 'confirmed' or (v_visit.status = 'completed' and coalesce(v_visit.outcome, 'thinking') = 'thinking')) then
    raise exception 'Seule une visite confirmée (ou en réflexion) peut recevoir un résultat.' using errcode = 'check_violation';
  end if;

  if p_outcome = 'booked' then
    if p_amount is null or p_amount <= 0 then
      raise exception 'Indique le montant de la réservation.' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.rental_cases
               where student_id = v_visit.student_id and listing_id = v_visit.listing_id and status not in ('closed', 'cancelled')) then
      raise exception 'Un dossier de location est déjà ouvert pour cet étudiant et cette maison.' using errcode = 'check_violation';
    end if;

    select nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '') into v_name
    from public.student_profiles where user_id = v_visit.student_id;
    v_name := coalesce(v_name, 'Étudiant');
    v_case_ref := 'DOS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    v_payment_ref := 'PAY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

    insert into public.rental_cases (reference, listing_id, student_id, student_name, status, needs_action, is_complete)
    values (v_case_ref, v_visit.listing_id, v_visit.student_id, v_name, 'payment_review', true, false)
    returning id into v_case_id;

    insert into public.payments (reference, rental_case_id, amount_tnd, status, kind, student_id, listing_id, payer_name, proof_path, purpose)
    values (v_payment_ref, v_case_id, p_amount, 'submitted', 'initial', v_visit.student_id, v_visit.listing_id, v_name,
            nullif(p_proof_path, ''), 'Réservation après visite');
  end if;

  update public.visit_requests set
    status = 'completed',
    outcome = p_outcome,
    outcome_note = v_note,
    outcome_amount_tnd = case when p_outcome = 'booked' then p_amount end,
    outcome_case_id = v_case_id,
    outcome_at = now(),
    outcome_by = auth.uid()
  where id = p_id;

  return jsonb_build_object('case_id', v_case_id, 'case_reference', v_case_ref, 'payment_reference', v_payment_ref);
end;
$$;

revoke execute on function public.staff_complete_visit_outcome(uuid, text, text, integer, text) from public, anon;
grant execute on function public.staff_complete_visit_outcome(uuid, text, text, integer, text) to authenticated;

notify pgrst, 'reload schema';
