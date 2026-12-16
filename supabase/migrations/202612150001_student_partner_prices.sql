-- AlmaDwell · Prix « faculté partenaire » affichés à l'étudiant (après 202611250009 et 202611250006).
-- Quand la faculté de l'étudiant est VÉRIFIÉE et partenaire (même règle que student_partner_discount),
-- l'application affiche sur chaque maison le nouveau loyer (en doré) à côté du loyer de base.
-- La réduction de chaque maison est calculée comme sur le bail et les relevés (202611250009) :
--   réduction = min(arrondi(loyer × % / 100), part AlmaDwell du mois)
--   part AlmaDwell = (loyer affiché − loyer saisi du propriétaire) + commission client sur le loyer saisi.
-- Elle ne vaut que pour les N premiers mois du bail (partner_discount_months).

create or replace function public.student_partner_offer()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_offer record;
  v_client_pct numeric := coalesce(public.current_client_commission_pct(), 0);
begin
  if v_user is null then
    return null;
  end if;
  select * into v_offer from public.student_partner_discount(v_user) limit 1;
  if v_offer.university_id is null then
    return null;
  end if;

  return jsonb_build_object(
    'university_id', v_offer.university_id,
    'university_name', (select coalesce(nullif(u.short_name, ''), u.name) from public.universities u where u.id = v_offer.university_id),
    'discount_pct', v_offer.discount_pct,
    'discount_months', v_offer.discount_months,
    -- { listing_id: réduction en TND } for the houses students can see.
    'discounts', coalesce((
      select jsonb_object_agg(l.id, d.amount)
      from public.listings l
      cross join lateral (select coalesce(l.sale_price_tnd, l.price_tnd) as rent,
                                 coalesce(l.base_sale_price_tnd, l.base_price_tnd, l.sale_price_tnd, l.price_tnd) as owner_rent) r
      cross join lateral (select (r.rent - r.owner_rent) + round(r.owner_rent * v_client_pct / 100.0, 2) as share) s
      cross join lateral (select least(round(r.rent * v_offer.discount_pct / 100.0)::integer, greatest(floor(s.share)::integer, 0)) as amount) d
      where l.status::text not in ('draft', 'archived') and d.amount > 0), '{}'::jsonb));
end;
$$;

revoke execute on function public.student_partner_offer() from public, anon;
grant execute on function public.student_partner_offer() to authenticated;

notify pgrst, 'reload schema';
