-- Nestora · Documents des contrats déposés par l'équipe (fichier, plus de lien à coller).
-- À appliquer après 202611090009_fix_reprice_where.sql.
--
--   • Bucket privé « contract-documents » (PDF ou image, 10 Mo max). Aucune règle d'accès :
--     seul le serveur (clé de service) lit et écrit, après vérification des droits. Le backoffice
--     et le portail client ouvrent les fichiers avec des liens signés valables 1 h.
--   • document_path = chemin du fichier dans le bucket. document_url reste pour les anciens liens.

alter table public.landlord_contracts add column if not exists document_path text;
alter table public.lease_contracts add column if not exists document_path text;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('contract-documents', 'contract-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end;
$$;
