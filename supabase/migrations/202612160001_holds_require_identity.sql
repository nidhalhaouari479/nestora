-- AlmaDwell · Option 24 h : pièce d'identité obligatoire, comme pour une demande de visite.
-- À appliquer après 202611250003_student_verifications.sql. Idempotente : peut être rejouée.
--
-- L'étudiant ne peut activer une option 24 h que si sa pièce d'identité (carte d'identité ou passeport)
-- est transmise : en attente de validation (pending) ou vérifiée (approved) — student_identity_ready().
-- Sinon student_place_hold échoue avec « identity_required » et l'application affiche « Vérifiez votre identité ».
-- Seul l'étudiant qui agit pour lui-même est concerné (l'équipe peut toujours créer une option pour lui).

drop trigger if exists holds_require_identity on public.holds;
create trigger holds_require_identity
before insert on public.holds
for each row execute function public.require_student_identity();

notify pgrst, 'reload schema';
