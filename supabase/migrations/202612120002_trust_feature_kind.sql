-- AlmaDwell · « Confiance » devient une liste de caractéristiques (comme équipements et conditions).
-- Étape 1/2 : nouvelle valeur de l'enum. Elle doit être validée (commit) avant d'être utilisée,
-- d'où un fichier séparé : appliquer ce fichier, puis 202612120003_trust_features.sql.
alter type public.feature_kind add value if not exists 'trust';
