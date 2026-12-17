-- AlmaDwell · Notifications push (Web Push) sur le téléphone de l'étudiant.
-- À appliquer après 202612160005_listing_video.sql.
--
-- 1. push_subscriptions : un abonnement par appareil (endpoint du navigateur), rattaché à l'étudiant
--    connecté. Écrit uniquement via push_subscribe() / push_unsubscribe() ; l'étudiant ne lit que les siens.
-- 2. Chaque nouvelle ligne de public.notifications (créée par les triggers existants) appelle en HTTP
--    (pg_net, après commit) la route /api/push/send de l'application, qui envoie le push aux appareils.
--
-- Configuration, une fois, dans le SQL editor (URL du site déployé + PUSH_WEBHOOK_SECRET du .env) :
--
--   insert into public.push_settings (id, dispatch_url, secret)
--   values (true, 'https://<domaine>/api/push/send', '<PUSH_WEBHOOK_SECRET>')
--   on conflict (id) do update set dispatch_url = excluded.dispatch_url, secret = excluded.secret;
--
-- Sans cette ligne, aucun appel n'est fait : les notifications restent visibles dans l'application comme avant.

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Abonnements
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  user_agent text check (length(user_agent) <= 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Students read own push subscriptions" on public.push_subscriptions;
create policy "Students read own push subscriptions" on public.push_subscriptions
for select to authenticated using (auth.uid() = user_id);

-- Enregistre (ou rattache au compte connecté) l'abonnement de cet appareil.
-- Un téléphone partagé passe au dernier compte connecté : il ne reçoit jamais les pushs de deux comptes.
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Connexion requise.';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'Abonnement push invalide.';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v_user, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 400))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, updated_at = now();
end;
$$;

-- Retire l'abonnement de cet appareil (désactivation ou déconnexion).
create or replace function public.push_unsubscribe(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke execute on function public.push_subscribe(text, text, text, text) from public, anon;
revoke execute on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;
grant execute on function public.push_unsubscribe(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Envoi : notification créée → /api/push/send
-- ---------------------------------------------------------------------------
-- Une seule ligne. RLS sans politique : invisible pour l'API publique (anon / authenticated).
create table if not exists public.push_settings (
  id boolean primary key default true check (id),
  dispatch_url text not null check (dispatch_url ~ '^https?://'),
  secret text not null check (length(secret) >= 32)
);

alter table public.push_settings enable row level security;
revoke all on public.push_settings from anon, authenticated;

create or replace function public.push_dispatch_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.push_settings;
begin
  select * into v_settings from public.push_settings where id;
  if not found or not exists (select 1 from public.push_subscriptions where user_id = new.user_id) then
    return new;
  end if;
  perform net.http_post(
    url := v_settings.dispatch_url,
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_settings.secret),
    timeout_milliseconds := 8000
  );
  return new;
exception when others then
  -- Un problème d'envoi push ne doit jamais empêcher la notification elle-même.
  return new;
end;
$$;

revoke execute on function public.push_dispatch_notification() from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push
after insert on public.notifications
for each row execute function public.push_dispatch_notification();
