-- AlmaDwell · Mes visites : nouveau type de notification « deux autres créneaux proposés ».
-- À appliquer AVANT 202612080021_visit_alternatives_reservation.sql : une valeur ajoutée à un enum ne peut pas
-- être utilisée dans la même transaction que son ajout.

alter type public.notification_type add value if not exists 'visit_alternatives';
