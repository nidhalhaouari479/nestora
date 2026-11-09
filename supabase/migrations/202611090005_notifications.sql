-- Nestora · Notifications étudiant (P51).
-- À appliquer après 202611090004_student_profile_settings.sql.
--
-- Chaque notification a un type (notification_type) ; l'application en déduit la catégorie,
-- l'icône et la couleur. Elles sont créées automatiquement par la base (triggers), quel que soit
-- le chemin (application, backoffice, SQL) :
--
--   Visites   : visit_requested, visit_confirmed, visit_cancelled, visit_completed
--   Options   : hold_placed, hold_final_window (3 h avant l'échéance), hold_expired,
--               hold_listing_rented, suspension_started
--   Paiements : booking_submitted, payment_verified, payment_rejected
--   Dossier   : case_contract, case_move_in, case_closed, case_cancelled
--   Compte    : password_changed, phone_changed, email_changed
--   Nestora   : announcement (message de l'équipe)
--
-- Un même événement ne crée qu'une notification (unique user_id + type + ref_id).
-- L'étudiant lit et marque ses notifications comme lues via student_notifications() et
-- student_mark_notifications_read().

-- ---------------------------------------------------------------------------
-- 1. Schéma
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.notification_type as enum (
    'visit_requested', 'visit_confirmed', 'visit_cancelled', 'visit_completed',
    'hold_placed', 'hold_final_window', 'hold_expired', 'hold_listing_rented', 'suspension_started',
    'booking_submitted', 'payment_verified', 'payment_rejected',
    'case_contract', 'case_move_in', 'case_closed', 'case_cancelled',
    'password_changed', 'phone_changed', 'email_changed',
    'announcement'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type public.notification_type not null,
  title text not null check (length(title) <= 140),
  body text not null default '' check (length(body) <= 400),
  link text,
  ref_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_once unique (user_id, type, ref_id)
);

create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists "Students read own notifications" on public.notifications;
create policy "Students read own notifications" on public.notifications
for select to authenticated using (auth.uid() = user_id);

-- Single entry point used by every trigger. Silently ignores a missing user.
create or replace function public.notify(p_user uuid, p_type public.notification_type, p_title text, p_body text, p_link text, p_ref uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user is null then
    return;
  end if;
  insert into public.notifications (user_id, type, title, body, link, ref_id)
  values (p_user, p_type, left(p_title, 140), left(coalesce(p_body, ''), 400), p_link, p_ref)
  on conflict (user_id, type, ref_id) do nothing;
end;
$$;

revoke execute on function public.notify(uuid, public.notification_type, text, text, text, uuid) from public, anon, authenticated;

create or replace function public.listing_title(p_listing uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select title from public.listings where id = p_listing), 'ton logement');
$$;

-- "mer. 12 nov." in French.
create or replace function public.fr_day(p_day date)
returns text language sql immutable as $$
  select (array['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'])[extract(dow from p_day)::int + 1]
    || ' ' || extract(day from p_day)::int || ' '
    || (array['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'])[extract(month from p_day)::int];
$$;

-- ---------------------------------------------------------------------------
-- 2. Visites
-- ---------------------------------------------------------------------------
create or replace function public.notify_visit_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text := public.listing_title(new.listing_id);
  v_link text := '/mon-logement/visites/' || new.id;
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.student_id, 'visit_requested', 'Demande de visite envoyée',
      v_title || ' · nous choisissons la date parmi tes disponibilités'
        || case when new.fee_tnd > 0 then ' · visite payante (' || new.fee_tnd || ' TND)' else '' end,
      v_link, new.id);
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'confirmed' then
    perform public.notify(new.student_id, 'visit_confirmed', 'Visite confirmée',
      v_title || ' · ' || public.fr_day(new.confirmed_date) || ' à ' || to_char(new.slot_start, 'HH24:MI'), v_link, new.id);
  elsif new.status = 'cancelled' and auth.uid() is distinct from new.student_id then
    -- Cancelled by the team (the student does not need a notice for their own cancellation).
    perform public.notify(new.student_id, 'visit_cancelled', 'Visite annulée',
      v_title || ' · cette visite ne compte pas parmi tes visites gratuites', v_link, new.id);
  elsif new.status = 'completed' then
    perform public.notify(new.student_id, 'visit_completed', 'Visite effectuée',
      v_title || ' · tu peux poser une option ou réserver ce logement', v_link, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists visit_requests_notify on public.visit_requests;
create trigger visit_requests_notify
after insert or update of status on public.visit_requests
for each row execute function public.notify_visit_change();

-- ---------------------------------------------------------------------------
-- 3. Options 24 h
-- ---------------------------------------------------------------------------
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
  end if;
  return new;
end;
$$;

drop trigger if exists holds_notify on public.holds;
create trigger holds_notify
after insert or update of status on public.holds
for each row execute function public.notify_hold_change();

create or replace function public.notify_suspension()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.notify(new.student_id, 'suspension_started', 'Nouvelles options suspendues',
    case when new.reason = 'late_confirmation' then 'Confirmation dans les 3 dernières heures sans visite effectuée · 7 jours'
         else 'Option expirée sans décision · 48 h' end
      || ' · jusqu’au ' || to_char(new.ends_at at time zone 'Africa/Tunis', 'DD/MM à HH24:MI'),
    '/mon-logement/options', new.id);
  return new;
end;
$$;

drop trigger if exists student_suspensions_notify on public.student_suspensions;
create trigger student_suspensions_notify
after insert on public.student_suspensions
for each row execute function public.notify_suspension();

-- Same as 202610170003, plus the "3 hours left" reminder (no scheduler: sent on each settle,
-- once per option thanks to the unique key).
create or replace function public.holds_settle()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.holds h set status = 'released', closed_at = now(), closed_reason = 'listing_rented'
  from public.listings l
  where l.id = h.listing_id and h.status = 'active' and l.status = 'rented';

  with expired as (
    update public.holds set status = 'expired', closed_at = expires_at, closed_reason = 'expired'
    where status = 'active' and expires_at <= now()
    returning id, student_id, expires_at
  )
  insert into public.student_suspensions (student_id, reason, hold_id, starts_at, ends_at)
  select student_id, 'hold_expired', id, expires_at, expires_at + interval '48 hours'
  from expired where student_id is not null
  on conflict (hold_id, reason) do nothing;

  insert into public.notifications (user_id, type, title, body, link, ref_id)
  select h.student_id, 'hold_final_window', 'Plus que 3 h pour ton option',
         public.listing_title(h.listing_id) || ' · confirme maintenant, sinon les nouvelles options seront suspendues 48 h',
         '/options/' || h.id, h.id
  from public.holds h
  where h.status = 'active' and h.student_id is not null
    and h.expires_at > now() and h.expires_at - now() <= public.hold_final_window()
  on conflict (user_id, type, ref_id) do nothing;

  with counts as (
    select l.id, greatest(l.hold_slots_total - (select count(*) from public.holds h where h.listing_id = l.id and h.status = 'active'), 0)::smallint as available
    from public.listings l
  )
  update public.listings l set hold_slots_available = c.available
  from counts c
  where c.id = l.id and l.hold_slots_available <> c.available;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Paiements & dossier
-- ---------------------------------------------------------------------------
create or replace function public.notify_payment_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := coalesce(new.student_id, (select student_id from public.rental_cases where id = new.rental_case_id));
begin
  if tg_op = 'INSERT' then
    if new.kind = 'initial' then
      perform public.notify(v_user, 'booking_submitted', 'Instant Booking envoyé',
        new.amount_tnd || ' TND déclarés · référence ' || new.reference || ' · vérification en cours', '/mon-logement/dossier', new.id);
    end if;
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'reconciled' then
    perform public.notify(v_user, 'payment_verified', 'Paiement vérifié',
      'Ton règlement de ' || new.amount_tnd || ' TND est confirmé', '/mon-logement/dossier', new.id);
  elsif new.status = 'rejected' then
    perform public.notify(v_user, 'payment_rejected', 'Paiement non validé',
      'Le règlement ' || new.reference || ' n’a pas pu être vérifié · contacte notre équipe', '/mon-logement/dossier', new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists payments_notify on public.payments;
create trigger payments_notify
after insert or update of status on public.payments
for each row execute function public.notify_payment_change();

create or replace function public.notify_case_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text := coalesce(public.listing_title(new.listing_id), 'ton logement');
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'contract' then
    perform public.notify(new.student_id, 'case_contract', 'Contrat en préparation', v_title || ' · ton paiement est validé', '/mon-logement/dossier', new.id);
  elsif new.status = 'move_in' then
    perform public.notify(new.student_id, 'case_move_in', 'Emménagement confirmé', 'Bienvenue dans ton nouveau chez-toi · ' || v_title, '/mon-logement/dossier', new.id);
  elsif new.status = 'closed' then
    perform public.notify(new.student_id, 'case_closed', 'Dossier terminé', v_title || ' · merci pour ta confiance', '/mon-logement/dossier', new.id);
  elsif new.status = 'cancelled' then
    perform public.notify(new.student_id, 'case_cancelled', 'Dossier annulé', v_title || ' · contacte notre équipe si tu as une question', '/mon-logement/dossier', new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists rental_cases_notify on public.rental_cases;
create trigger rental_cases_notify
after update of status on public.rental_cases
for each row execute function public.notify_case_change();

-- ---------------------------------------------------------------------------
-- 5. Compte (sécurité)
-- ---------------------------------------------------------------------------
create or replace function public.notify_profile_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := (select user_id from public.student_profiles where id = new.student_profile_id);
  v_by text := case when new.changed_by_role = 'staff' then ' par l’équipe Nestora' else '' end;
begin
  if new.field = 'password' then
    perform public.notify(v_user, 'password_changed', 'Mot de passe modifié',
      'Ton mot de passe a été changé' || v_by || ' · si ce n’est pas toi, contacte-nous', '/profil/parametres', new.id);
  elsif new.field = 'phone' then
    perform public.notify(v_user, 'phone_changed', 'Numéro de téléphone modifié',
      'Nouveau numéro : ' || coalesce(new.new_value, '—') || v_by, '/profil/parametres', new.id);
  elsif new.field = 'email' then
    perform public.notify(v_user, 'email_changed', 'Adresse e-mail modifiée',
      'Nouvelle adresse : ' || coalesce(new.new_value, '—') || v_by, '/profil/parametres', new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists student_profile_changes_notify on public.student_profile_changes;
create trigger student_profile_changes_notify
after insert on public.student_profile_changes
for each row execute function public.notify_profile_change();

-- ---------------------------------------------------------------------------
-- 6. Lecture par l'étudiant
-- ---------------------------------------------------------------------------
create or replace function public.student_notifications(p_limit integer default 50)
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
  -- Generate time-based reminders (3 h left on an option) before reading.
  perform public.holds_settle();
  return jsonb_build_object(
    'unread', (select count(*) from public.notifications where user_id = v_user and read_at is null),
    'items', coalesce((
      select jsonb_agg(to_jsonb(n) - 'user_id' order by n.created_at desc)
      from (select * from public.notifications where user_id = v_user order by created_at desc limit least(greatest(p_limit, 1), 200)) n
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.student_unread_notifications()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.notifications where user_id = auth.uid() and read_at is null;
$$;

-- null = mark everything as read.
create or replace function public.student_mark_notifications_read(p_ids uuid[] default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
end;
$$;

revoke execute on function public.student_notifications(integer) from public, anon;
revoke execute on function public.student_unread_notifications() from public, anon;
revoke execute on function public.student_mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.student_notifications(integer) to authenticated;
grant execute on function public.student_unread_notifications() to authenticated;
grant execute on function public.student_mark_notifications_read(uuid[]) to authenticated;

notify pgrst, 'reload schema';
