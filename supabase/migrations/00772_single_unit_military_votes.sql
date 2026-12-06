-- 00772: soldiers and tanks are purchased one at a time; each unit adds one vote.
-- Existing inventory counts are preserved as-is and now represent individual units.

UPDATE public.shop_items SET
  name = 'Żołnierz',
  description = 'Zakup pojedynczego żołnierza. Każdy żołnierz daje 1 głos wojenny.'
WHERE code = 'soldiers';

UPDATE public.shop_items SET
  name = 'Czołg',
  description = 'Zakup pojedynczego czołgu. Każdy czołg daje 1 głos wojenny.'
WHERE code = 'tanks';

CREATE OR REPLACE VIEW public.country_stats
WITH (security_invoker = true) AS
SELECT
  c.id AS country_id, c.name, c.flag, c.balance, c.coal, c.oil, c.copper, c.iron, c.uranium,
  c.aa_defense, c.missile_1, c.missile_2, c.missile_3, c.soldier_packs, c.tank_packs,
  (c.soldier_packs + c.tank_packs) AS war_votes,
  coalesce(b.regions_count, 0) AS regions_count,
  coalesce(b.gross_income, 0::numeric) AS gross_income,
  coalesce(b.coal_upkeep, 0::numeric) AS coal_upkeep,
  coalesce(b.coal_prod, 0::numeric) AS coal_prod,
  coalesce(b.oil_prod, 0::numeric) AS oil_prod,
  coalesce(b.copper_prod, 0::numeric) AS copper_prod,
  coalesce(b.iron_prod, 0::numeric) AS iron_prod,
  coalesce(b.uranium_prod, 0::numeric) AS uranium_prod,
  coalesce(b.forts, 0) AS forts,
  (
    c.aa_defense::numeric * 1000000000
    + c.missile_1::numeric * 2000000000
    + c.missile_2::numeric * 5000000000
    + c.missile_3::numeric * 12000000000
    + c.soldier_packs::numeric * 20000000000
    + c.tank_packs::numeric * 30000000000
    + coalesce(b.fort_votes, 0)::numeric * 40000000000
  )::numeric(30,0) AS military_value,
  least(coalesce(b.fort_votes, 0), 2147483647)::int AS fort_votes,
  least(c.soldier_packs + c.tank_packs + coalesce(b.fort_votes, 0), 2147483647)::int AS total_votes,
  least(c.soldier_packs + c.tank_packs, 2147483647)::int AS vote_potential,
  least(coalesce(b.region_aa_total, 0), 2147483647)::int AS region_aa_total
FROM public.countries c
LEFT JOIN (
  SELECT
    r.country_id,
    count(distinct r.id) AS regions_count,
    sum(coalesce(si.income_kr, 0)) AS gross_income,
    sum(coalesce(si.upkeep_coal, 0)) AS coal_upkeep,
    sum(case when si.produces = 'coal' then coalesce(si.produces_amount, 0) else 0 end) AS coal_prod,
    sum(case when si.produces = 'oil' then coalesce(si.produces_amount, 0) else 0 end) AS oil_prod,
    sum(case when si.produces = 'copper' then coalesce(si.produces_amount, 0) else 0 end) AS copper_prod,
    sum(case when si.produces = 'iron' then coalesce(si.produces_amount, 0) else 0 end) AS iron_prod,
    sum(case when si.produces = 'uranium' then coalesce(si.produces_amount, 0) else 0 end) AS uranium_prod,
    count(s.id) FILTER (WHERE s.building IN ('fort_1','fort_2','fort_3')) AS forts,
    sum(case s.building when 'fort_1' then 1 when 'fort_2' then 2 when 'fort_3' then 3 else 0 end) AS fort_votes,
    (SELECT sum(r2.aa_defense) FROM public.regions r2 WHERE r2.country_id = r.country_id) AS region_aa_total
  FROM public.regions r
  LEFT JOIN public.region_slots s ON s.region_id = r.id
  LEFT JOIN public.shop_items si ON si.building = s.building
  GROUP BY r.country_id
) b ON b.country_id = c.id;

CREATE OR REPLACE VIEW public.public_ranking
WITH (security_invoker = false) AS
SELECT
  c.id AS country_id,
  c.name,
  c.flag,
  coalesce(x.gross_income, 0::numeric) AS gross_income,
  (
    c.aa_defense::numeric * 1000000000
    + c.missile_1::numeric * 2000000000
    + c.missile_2::numeric * 5000000000
    + c.missile_3::numeric * 12000000000
    + c.soldier_packs::numeric * 20000000000
    + c.tank_packs::numeric * 30000000000
    + coalesce(x.fort_votes, 0)::numeric * 40000000000
  )::numeric(30,0) AS military_value,
  (c.soldier_packs + c.tank_packs) AS war_votes,
  coalesce(x.regions_count, 0)::int AS regions_count
FROM public.countries c
LEFT JOIN (
  SELECT
    r.country_id,
    count(distinct r.id) AS regions_count,
    sum(coalesce(si.income_kr, 0)) AS gross_income,
    sum(case s.building when 'fort_1' then 1 when 'fort_2' then 2 when 'fort_3' then 3 else 0 end) AS fort_votes
  FROM public.regions r
  LEFT JOIN public.region_slots s ON s.region_id = r.id
  LEFT JOIN public.shop_items si ON si.building = s.building
  GROUP BY r.country_id
) x ON x.country_id = c.id
WHERE c.name NOT IN ('Testy v1', 'Testy v2')
   OR public.has_role(auth.uid(), 'MAIN_ADMIN');

GRANT SELECT ON public.country_stats TO authenticated;
GRANT SELECT ON public.public_ranking TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.purchase_unit(
  p_country_id uuid,
  p_item_code text,
  p_qty integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_item public.shop_items;
  v_qty integer;
BEGIN
  IF p_item_code IN ('soldiers', 'tanks') THEN
    IF p_qty IS DISTINCT FROM 1 THEN
      RAISE EXCEPTION 'Żołnierzy i czołgi kupuje się pojedynczo';
    END IF;
    v_qty := 1;
  ELSE
    IF p_qty IS NULL OR p_qty < 1 OR p_qty > 100000 THEN
      RAISE EXCEPTION 'Nieprawidłowa ilość';
    END IF;
    v_qty := p_qty;
  END IF;

  PERFORM public.assert_can_manage(p_country_id);

  IF p_item_code = 'aa' THEN
    RAISE EXCEPTION 'OPL kupuje się dla konkretnego regionu';
  END IF;

  SELECT * INTO v_item FROM public.shop_items WHERE code = p_item_code AND active;
  IF v_item.code IS NULL THEN RAISE EXCEPTION 'Nie znaleziono produktu'; END IF;
  IF v_item.building IS NOT NULL THEN RAISE EXCEPTION 'Ten obiekt buduje się w regionie'; END IF;

  IF p_item_code NOT IN ('soldiers', 'tanks') THEN
    PERFORM public.charge_country(p_country_id, v_item, v_qty);
    UPDATE public.countries SET
      missile_1 = missile_1 + CASE WHEN p_item_code = 'missile_1' THEN v_qty ELSE 0 END,
      missile_2 = missile_2 + CASE WHEN p_item_code = 'missile_2' THEN v_qty ELSE 0 END,
      missile_3 = missile_3 + CASE WHEN p_item_code = 'missile_3' THEN v_qty ELSE 0 END
    WHERE id = p_country_id;
  ELSE
    PERFORM public.charge_country(p_country_id, v_item, 1);
    UPDATE public.countries SET
      soldier_packs = soldier_packs + CASE WHEN p_item_code = 'soldiers' THEN 1 ELSE 0 END,
      tank_packs = tank_packs + CASE WHEN p_item_code = 'tanks' THEN 1 ELSE 0 END
    WHERE id = p_country_id;
  END IF;

  INSERT INTO public.transactions (country_id, kind, label, amount_kr, actor_id, details)
  VALUES (
    p_country_id, 'PURCHASE', 'Zakup: ' || CASE WHEN v_item.code = 'soldiers' THEN 'Żołnierz' WHEN v_item.code = 'tanks' THEN 'Czołg' ELSE v_item.name END || ' x' || v_qty,
    -(v_item.cost_kr * v_qty), auth.uid(),
    jsonb_build_object('item', v_item.code, 'qty', v_qty)
  );

  RETURN jsonb_build_object('ok', true);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.purchase_unit(uuid, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.purchase_unit(uuid, text, integer) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
