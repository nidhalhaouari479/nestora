-- AlmaDwell · Emménagement : contrôle des informations de la maison et remarques (après 202611240001 et 202612140001).
--   • house_checks : au rendez-vous, l'équipe coche chaque information de la fiche maison constatée sur place
--     (adresse, type, places, loyer, client, facultés, photos) et chaque ligne des « Informations complémentaires ».
--     Chaque coche garde l'information telle qu'elle était au moment du contrôle :
--     [{"key": "address", "label": "Adresse / localisation", "value": "El Manar, Tunis", "checked": true}, ...]
--   • remarks : remarques libres clé / valeur ajoutées pendant l'emménagement : [{"label": "...", "value": "..."}].
-- Écriture par l'équipe via la policy existante de lease_move_ins.

alter table public.lease_move_ins
  add column if not exists house_checks jsonb not null default '[]'::jsonb,
  add column if not exists remarks jsonb not null default '[]'::jsonb;

alter table public.lease_move_ins drop constraint if exists lease_move_ins_house_checks_array;
alter table public.lease_move_ins add constraint lease_move_ins_house_checks_array check (jsonb_typeof(house_checks) = 'array');
alter table public.lease_move_ins drop constraint if exists lease_move_ins_remarks_array;
alter table public.lease_move_ins add constraint lease_move_ins_remarks_array check (jsonb_typeof(remarks) = 'array' and jsonb_array_length(remarks) <= 30);

notify pgrst, 'reload schema';
