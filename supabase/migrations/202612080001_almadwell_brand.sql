-- AlmaDwell rebranding: the platform formerly named « Nestora » is now « AlmaDwell ».
-- Rewrites every public function whose body still shows the old name to students or staff
-- (notification titles, error messages), then renames it in notifications already sent.
-- Technical identifiers (storage bucket, cookies, payment recipient value 'nestora') are unchanged.

do $$
declare
  fn record;
  def text;
begin
  for fn in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.prosrc like '%Nestora%'
  loop
    def := pg_get_functiondef(fn.oid);
    def := replace(def, 'l''équipe Nestora', 'l''équipe AlmaDwell');
    def := replace(def, 'l’équipe Nestora', 'l’équipe AlmaDwell');
    def := replace(def, 'Nestora', 'AlmaDwell');
    execute def;
  end loop;
end
$$;

update public.notifications
set title = replace(title, 'Nestora', 'AlmaDwell'),
    body = replace(body, 'Nestora', 'AlmaDwell')
where title like '%Nestora%' or body like '%Nestora%';
