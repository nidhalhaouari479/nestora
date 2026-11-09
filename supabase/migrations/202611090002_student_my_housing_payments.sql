-- Nestora · « Mon dossier » côté étudiant : paiements du dossier de location.
-- À appliquer après 202611090001_listing_visit_activity.sql.
--
-- student_my_housing() renvoie en plus, pour chaque dossier (cases) : updated_at, le loyer du
-- logement (listing.price_tnd) et les paiements de l'étudiant sur ce dossier (référence, type
-- initial / solde, statut submitted / reconciled / rejected, montant, dates). Le reste est inchangé.

create or replace function public.student_my_housing()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'visits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'reference', v.reference, 'status', v.status,
        'proposed_slots', v.proposed_slots, 'confirmed_date', v.confirmed_date,
        'slot_start', to_char(v.slot_start, 'HH24:MI'), 'slot_end', to_char(v.slot_end, 'HH24:MI'),
        'created_at', v.created_at,
        'listing', jsonb_build_object(
          'slug', l.slug, 'title', l.title, 'neighborhood', l.neighborhood, 'city', l.city,
          'is_published', l.status = 'published',
          'maps_url', case when v.status in ('confirmed', 'completed') then l.maps_url end,
          'photo', (select jsonb_build_object('url', p.url, 'position', p.position)
                    from public.listing_photos p where p.listing_id = l.id order by p.sort_order limit 1))
      ) order by case when v.status in ('requested', 'slot_confirmation', 'confirmed') then 0 else 1 end, v.created_at desc)
      from public.visit_requests v
      join public.listings l on l.id = v.listing_id
      where v.student_id = v_user), '[]'::jsonb),

    'holds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id, 'status', h.status, 'expires_at', h.expires_at, 'created_at', h.created_at,
        'listing', jsonb_build_object('slug', l.slug, 'title', l.title, 'neighborhood', l.neighborhood,
          'is_published', l.status = 'published',
          'photo', (select jsonb_build_object('url', p.url, 'position', p.position)
                    from public.listing_photos p where p.listing_id = l.id order by p.sort_order limit 1))
      ) order by h.created_at desc)
      from public.holds h
      join public.listings l on l.id = h.listing_id
      where h.student_id = v_user), '[]'::jsonb),

    'cases', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'reference', c.reference, 'status', c.status, 'is_complete', c.is_complete,
        'created_at', c.created_at,
        'updated_at', c.updated_at,
        'payments', coalesce((
          select jsonb_agg(jsonb_build_object(
            'reference', p.reference, 'kind', p.kind, 'status', p.status, 'amount_tnd', p.amount_tnd,
            'submitted_at', p.submitted_at, 'reconciled_at', p.reconciled_at
          ) order by p.submitted_at)
          from public.payments p where p.rental_case_id = c.id), '[]'::jsonb),
        'listing', case when l.id is null then null else jsonb_build_object('slug', l.slug, 'title', l.title,
          'neighborhood', l.neighborhood, 'is_published', l.status = 'published', 'price_tnd', l.price_tnd,
          'photo', (select jsonb_build_object('url', p.url, 'position', p.position)
                    from public.listing_photos p where p.listing_id = l.id order by p.sort_order limit 1)) end
      ) order by c.created_at desc)
      from public.rental_cases c
      left join public.listings l on l.id = c.listing_id
      where c.student_id = v_user), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.student_my_housing() from public, anon;
grant execute on function public.student_my_housing() to authenticated;

notify pgrst, 'reload schema';
