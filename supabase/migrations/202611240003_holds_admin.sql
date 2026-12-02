-- Backoffice « Hold 24h » : annulation administrative d'une option, avec motif et auteur.
-- À appliquer après 202611240002_finance_operations.sql.

alter table public.holds drop constraint if exists holds_closed_reason_check;
alter table public.holds add constraint holds_closed_reason_check
  check (closed_reason in ('released', 'expired', 'listing_rented', 'instant_booking', 'admin_cancelled'));

alter table public.holds
  add column if not exists closed_note text check (closed_note is null or length(closed_note) <= 500),
  add column if not exists closed_by uuid references auth.users(id) on delete set null,
  add column if not exists closed_by_name text;

alter type public.notification_type add value if not exists 'hold_cancelled';

-- Annuler une option depuis le backoffice (super_admin ; recopié aux autres rôles par le trigger de synchronisation).
insert into public.staff_role_permissions (role, permission) values ('super_admin', 'holds.manage')
on conflict do nothing;

-- Same notifications as before, plus the administrative cancellation (no penalty for the student).
create or replace function public.notify_hold_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text := public.listing_title(new.listing_id);
  v_link text := '/options/' || new.id;
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.student_id, 'hold_placed', 'Option 24 h activée',
      v_title || ' · confirme ou libère-la au plus tard 3 h avant son expiration', v_link, new.id);
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'expired' then
    perform public.notify(new.student_id, 'hold_expired', 'Option expirée',
      v_title || ' · sans décision, les nouvelles options sont suspendues 48 h', v_link, new.id);
  elsif new.status = 'released' and new.closed_reason = 'listing_rented' then
    perform public.notify(new.student_id, 'hold_listing_rented', 'Logement loué',
      v_title || ' a été loué par un autre étudiant · ton option est fermée sans pénalité', v_link, new.id);
  elsif new.status = 'released' and new.closed_reason = 'admin_cancelled' then
    perform public.notify(new.student_id, 'hold_cancelled', 'Option annulée par Nestora',
      v_title || ' · ton option a été fermée par notre équipe, sans pénalité', v_link, new.id);
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
