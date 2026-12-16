-- AlmaDwell · Option 24 h : 3 options actives maximum par étudiant (au lieu de 2).
-- À appliquer après 202611090003_rules_and_settings.sql. Idempotente : peut être rejouée.
--
-- student_place_hold refuse la 4e option active avec « student_limit » ; student_hold_overview renvoie
-- my_limit = 3. L'application affiche alors la fenêtre « Vous avez déjà 3 options actives ».
-- (La limite par logement reste de 3 étudiants en même temps.)

create or replace function public.student_holds_limit() returns integer language sql immutable as $$ select 3 $$;

notify pgrst, 'reload schema';
