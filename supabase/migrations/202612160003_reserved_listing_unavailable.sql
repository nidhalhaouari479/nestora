-- Paiement de réservation validé → le logement devient indisponible.
-- À appliquer après 202612160002_three_holds_per_student.sql.
--
-- Quand l'équipe confirme le paiement de réservation (payments.kind = 'initial', statut 'reconciled')
-- d'un dossier, une place du logement est retirée. S'il ne reste plus de place :
--   • l'app étudiante affiche « Indisponible » (logement publié avec 0 place) ;
--   • les options actives des autres étudiants sont fermées sans pénalité (« Logement loué ») ;
--   • leurs visites en cours sont annulées avec un motif ;
--   • aucune nouvelle option ni demande de visite n'est acceptée.
-- Une place n'est retirée qu'une fois par dossier, même si le paiement est revalidé plus tard.

alter table public.rental_cases
  add column if not exists place_reserved_at timestamptz;

create or replace function public.payments_reserve_listing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing uuid;
  v_student uuid;
  v_left smallint;
begin
  if new.kind <> 'initial' or new.status <> 'reconciled' or new.rental_case_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'reconciled' then
    return new;
  end if;

  -- Once per rental case.
  update public.rental_cases set place_reserved_at = now()
  where id = new.rental_case_id and place_reserved_at is null and listing_id is not null
  returning listing_id, student_id into v_listing, v_student;
  if v_listing is null then
    return new;
  end if;

  update public.listings set available_places = greatest(available_places - 1, 0)
  where id = v_listing
  returning available_places into v_left;

  if coalesce(v_left, 0) > 0 then
    return new;
  end if;

  -- No place left: other students' options close with no penalty (notified as « Logement loué »).
  update public.holds set status = 'released', closed_at = now(), closed_reason = 'listing_rented'
  where listing_id = v_listing and status = 'active' and student_id is distinct from v_student;

  -- Their visits still in progress are cancelled (the student is notified by visit_requests_notify).
  update public.visit_requests
  set status = 'cancelled', cancel_reason = 'Ce logement vient d''être réservé par un autre étudiant.'
  where listing_id = v_listing and student_id is distinct from v_student
    and status in ('requested', 'slot_confirmation', 'confirmed');

  update public.listings l
  set hold_slots_available = greatest(l.hold_slots_total - (select count(*) from public.holds h where h.listing_id = l.id and h.status = 'active'), 0)::smallint
  where l.id = v_listing;

  return new;
end;
$$;

drop trigger if exists payments_reserve_listing on public.payments;
create trigger payments_reserve_listing
after insert or update of status on public.payments
for each row execute function public.payments_reserve_listing();

-- A listing with no place left accepts no new option nor visit request.
create or replace function public.require_listing_place()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.listings where id = new.listing_id and available_places <= 0) then
    raise exception 'Ce logement n''est plus disponible.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists holds_require_listing_place on public.holds;
create trigger holds_require_listing_place
before insert on public.holds
for each row execute function public.require_listing_place();

drop trigger if exists visit_requests_require_listing_place on public.visit_requests;
create trigger visit_requests_require_listing_place
before insert on public.visit_requests
for each row execute function public.require_listing_place();

revoke execute on function public.payments_reserve_listing() from public, anon, authenticated;
revoke execute on function public.require_listing_place() from public, anon, authenticated;

notify pgrst, 'reload schema';
