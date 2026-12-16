-- AlmaDwell · Retours de l'équipe sur les demandes clients (après 202612070001 et 202612140001).
--   • Nouveau statut « rejected » (Refusée) : l'équipe refuse une demande avec un motif obligatoire.
--   • reply : le retour de l'équipe (facultatif quand la demande est traitée, obligatoire quand elle est refusée),
--     affiché au client dans son espace (page « Mes demandes » et fiche de la maison).
--   • client_seen_at : le client a vu le retour (badge « Mes demandes » de l'espace client).
-- Les écritures restent celles de 202612070001 : l'équipe met à jour via sa policy (properties.manage),
-- le client lit et marque « vu » par le serveur du backoffice (clé service, filtré sur son landlord_id).

alter table public.listing_change_requests
  add column if not exists reply text,
  add column if not exists client_seen_at timestamptz;

alter table public.listing_change_requests drop constraint if exists listing_change_requests_status_check;
alter table public.listing_change_requests add constraint listing_change_requests_status_check
  check (status in ('open', 'done', 'rejected'));

alter table public.listing_change_requests drop constraint if exists listing_change_requests_reply_length;
alter table public.listing_change_requests add constraint listing_change_requests_reply_length
  check (reply is null or length(reply) <= 1000);

-- Requests handled before this migration carried no reply: nothing new for the client.
update public.listing_change_requests set client_seen_at = coalesce(handled_at, now())
where status <> 'open' and client_seen_at is null;

-- A refusal always carries its reason.
alter table public.listing_change_requests drop constraint if exists listing_change_requests_reject_reason;
alter table public.listing_change_requests add constraint listing_change_requests_reject_reason
  check (status <> 'rejected' or length(trim(coalesce(reply, ''))) >= 10);

-- Unseen replies of a client (badge of the client space).
create index if not exists listing_change_requests_unseen_idx on public.listing_change_requests (landlord_id)
  where status <> 'open' and client_seen_at is null;

notify pgrst, 'reload schema';
