-- AlmaDwell · Mon loyer : types de notification du suivi des loyers étudiants.
-- À appliquer AVANT 202612080041_student_rent.sql (une valeur d'enum ajoutée ne peut pas servir
-- dans la même transaction).
--
--   rent_cash_ready        : l'étudiant indique que son loyer en espèces est prêt pour la collecte
--   rent_submitted         : justificatif (virement ou reçu espèces) transmis, en vérification
--   rent_validated         : paiement validé par l'équipe AlmaDwell
--   rent_correction        : justificatif à corriger (motif communiqué)
--   rent_collector_declared: le collecteur a déclaré avoir reçu le loyer (non validant)
--   rent_delay_requested   : demande de délai / retard signalé enregistré
--   rent_delay_granted     : délai accordé (nouvelle échéance)
--   rent_delay_refused     : délai refusé (échéance initiale maintenue)
--   rent_month_opened      : nouvelle échéance mensuelle disponible

alter type public.notification_type add value if not exists 'rent_cash_ready';
alter type public.notification_type add value if not exists 'rent_submitted';
alter type public.notification_type add value if not exists 'rent_validated';
alter type public.notification_type add value if not exists 'rent_correction';
alter type public.notification_type add value if not exists 'rent_collector_declared';
alter type public.notification_type add value if not exists 'rent_delay_requested';
alter type public.notification_type add value if not exists 'rent_delay_granted';
alter type public.notification_type add value if not exists 'rent_delay_refused';
alter type public.notification_type add value if not exists 'rent_month_opened';
