-- 00794: allow public ranking reads without exposing arbitrary role checks.
-- The helper only checks the role of the current JWT identity.
CREATE OR REPLACE FUNCTION public.is_main_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles AS ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'MAIN_ADMIN'::public.app_role
  );
$function$;

REVOKE ALL ON FUNCTION public.is_main_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_main_admin() TO anon, authenticated;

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
   OR public.is_main_admin();

GRANT SELECT ON public.public_ranking TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
