-- Vidéo de présentation d'une maison (en plus des photos).
-- Le backoffice envoie le fichier directement dans le bucket public nestora-media
-- (dossier listings-videos/) via un lien d'envoi signé, puis enregistre son adresse ici.
alter table public.listings
  add column if not exists video_url text
    check (video_url is null or (video_url ~ '^https?://' and length(video_url) <= 600));

notify pgrst, 'reload schema';
