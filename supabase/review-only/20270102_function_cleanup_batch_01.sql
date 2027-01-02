-- REVIEW-ONLY PATCH — NOT APPLIED TO THE DATABASE.
-- Batch 1 (functions 1–20): narrow correctness fixes with no intended gameplay-rule changes.
-- Review against the current production definitions before converting this draft into a migration.

BEGIN;

-- 1) Do not report a successful assignment when the target profile/country is missing.
CREATE OR REPLACE FUNCTION public.admin_assign_country(
  p_user_id uuid,
  p_country_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF public.gameplay_lock_blocks() THEN
    RAISE EXCEPTION 'Rozgrywka jest tymczasowo zablokowana na czas Winter Fest';
  END IF;

  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_user_id IS NULL OR p_country_id IS NULL THEN
    RAISE EXCEPTION 'Gracz i państwo są wymagane';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.countries
    WHERE id = p_country_id
  ) THEN
    RAISE EXCEPTION 'Nie znaleziono państwa';
  END IF;

  UPDATE public.profiles
  SET country_id = p_country_id
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono profilu gracza';
  END IF;

  INSERT INTO public.admin_actions (actor_id, country_id, action, details)
  VALUES (
    auth.uid(),
    p_country_id,
    'ASSIGN_COUNTRY',
    jsonb_build_object('user_id', p_user_id)
  );

  RETURN jsonb_build_object('ok', true);
END;
$function$;

-- 2) Lock the profile before checking/creating a country to prevent concurrent
-- admin requests from creating multiple countries for the same unassigned player.
CREATE OR REPLACE FUNCTION public.admin_create_country_for_user(
  p_user_id uuid,
  p_name text,
  p_flag text DEFAULT ''::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_country_id uuid;
  v_existing_country_id uuid;
BEGIN
  IF public.gameplay_lock_blocks() THEN
    RAISE EXCEPTION 'Rozgrywka jest tymczasowo zablokowana na czas Winter Fest';
  END IF;

  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Nie wybrano gracza';
  END IF;

  SELECT country_id
  INTO v_existing_country_id
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono gracza';
  END IF;

  IF v_existing_country_id IS NOT NULL THEN
    RAISE EXCEPTION 'Gracz ma już przypisane państwo';
  END IF;

  IF COALESCE(trim(p_name), '') = '' THEN
    RAISE EXCEPTION 'Nazwa państwa jest wymagana';
  END IF;

  INSERT INTO public.countries (name, flag)
  VALUES (trim(p_name), COALESCE(nullif(trim(p_flag), ''), ''))
  RETURNING id INTO v_country_id;

  PERFORM public.grant_starter_factories(v_country_id);

  UPDATE public.profiles
  SET country_id = v_country_id
  WHERE id = p_user_id;

  INSERT INTO public.admin_actions (actor_id, country_id, action, details)
  VALUES (
    auth.uid(),
    v_country_id,
    'CREATE_AND_ASSIGN_COUNTRY',
    jsonb_build_object(
      'name', trim(p_name),
      'user_id', p_user_id,
      'starter_factories', 3
    )
  );

  RETURN v_country_id;
END;
$function$;

-- 3) Reject null quantity/slot explicitly instead of relying on downstream
-- NULL arithmetic, loop bounds, or table constraints.
CREATE OR REPLACE FUNCTION public.admin_grant_building(
  p_country_id uuid,
  p_region_id uuid,
  p_slot_index smallint,
  p_building text,
  p_quantity integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role text;
  v_item public.shop_items;
  v_i int;
  v_slot smallint;
  v_granted integer := 0;
BEGIN
  IF public.gameplay_lock_blocks() THEN
    RAISE EXCEPTION 'Rozgrywka jest tymczasowo zablokowana na czas Winter Fest';
  END IF;

  SELECT role::text
  INTO v_role
  FROM public.user_roles
  WHERE user_id = auth.uid()
    AND role IN ('ADMIN', 'MAIN_ADMIN')
  ORDER BY role DESC
  LIMIT 1;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_country_id IS NULL OR p_region_id IS NULL THEN
    RAISE EXCEPTION 'Państwo i region są wymagane';
  END IF;

  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 9 THEN
    RAISE EXCEPTION 'Nieprawidłowa ilość';
  END IF;

  IF p_slot_index IS NULL OR p_slot_index < 1
     OR p_slot_index + p_quantity - 1 > 9 THEN
    RAISE EXCEPTION 'Budynki muszą mieścić się w slotach 1–9';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.countries WHERE id = p_country_id
  ) THEN
    RAISE EXCEPTION 'Nie znaleziono państwa';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.regions
    WHERE id = p_region_id AND country_id = p_country_id
  ) THEN
    RAISE EXCEPTION 'Region nie należy do państwa';
  END IF;

  SELECT *
  INTO v_item
  FROM public.shop_items
  WHERE building = p_building::building_type
    AND active
  LIMIT 1;

  IF v_item.building IS NULL THEN
    RAISE EXCEPTION 'Nie znaleziono aktywnego budynku';
  END IF;

  -- Serialize admin allocations within this region.
  PERFORM 1
  FROM public.regions
  WHERE id = p_region_id
  FOR UPDATE;

  FOR v_i IN 0..p_quantity - 1 LOOP
    v_slot := p_slot_index + v_i;

    IF EXISTS (
      SELECT 1
      FROM public.region_slots
      WHERE region_id = p_region_id
        AND slot_index = v_slot
    ) THEN
      RAISE EXCEPTION 'Slot % jest już zajęty', v_slot;
    END IF;

    INSERT INTO public.region_slots (region_id, slot_index, building)
    VALUES (p_region_id, v_slot, p_building::building_type);

    v_granted := v_granted + 1;
  END LOOP;

  INSERT INTO public.admin_actions (action, country_id, details, actor_id)
  VALUES (
    'GRANT_BUILDING',
    p_country_id,
    jsonb_build_object(
      'region_id', p_region_id,
      'slot', p_slot_index,
      'building', p_building,
      'quantity', v_granted,
      'bypass_requirements', true
    ),
    auth.uid()
  );

  RETURN jsonb_build_object(
    'ok', true,
    'quantity', v_granted,
    'bypass_requirements', true
  );
END;
$function$;

-- 4) Do not report success or write a misleading audit row for a missing region.
CREATE OR REPLACE FUNCTION public.admin_delete_region(p_region_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_country uuid;
BEGIN
  IF public.gameplay_lock_blocks() THEN
    RAISE EXCEPTION 'Rozgrywka jest tymczasowo zablokowana na czas Winter Fest';
  END IF;

  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_region_id IS NULL THEN
    RAISE EXCEPTION 'Nie wybrano regionu';
  END IF;

  SELECT country_id
  INTO v_country
  FROM public.regions
  WHERE id = p_region_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono regionu';
  END IF;

  DELETE FROM public.regions
  WHERE id = p_region_id;

  INSERT INTO public.admin_actions (actor_id, country_id, action, details)
  VALUES (
    auth.uid(),
    v_country,
    'DELETE_REGION',
    jsonb_build_object('region_id', p_region_id)
  );

  RETURN jsonb_build_object('ok', true);
END;
$function$;

COMMIT;

-- Verification checklist before deployment:
-- - Run pg_get_functiondef for all four signatures and compare against this draft.
-- - Verify the app still calls the same RPC names and argument names.
-- - Test null/missing IDs, duplicate concurrent country assignment, null slot/quantity,
--   occupied slots, and successful operations in a disposable/staging project.
-- - Do not apply until the FK/history questions around country/player deletion are resolved.
