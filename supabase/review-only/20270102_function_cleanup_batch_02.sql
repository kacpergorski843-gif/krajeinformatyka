-- REVIEW-ONLY PATCH — NOT APPLIED TO THE DATABASE.
-- Batch 2 (functions 21–40): confirmed correctness and input-validation fixes.
-- Preserve the existing game rules and signatures; validate on staging before deployment.

BEGIN;

-- 21) Revert history requires actor_id (NOT NULL, no default).
-- The previous function omitted this column, so the revert INSERT failed.
CREATE OR REPLACE FUNCTION public.admin_revert_region_occupation(p_region_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_role text;
  v_controller uuid;
  v_owner uuid;
  v_occupied_at timestamptz;
  v_latest_event_type text;
  v_latest_country_id uuid;
BEGIN
  IF public.gameplay_lock_blocks() THEN
    RAISE EXCEPTION 'Rozgrywka jest tymczasowo zablokowana na czas Winter Fest';
  END IF;

  SELECT ur.role::text INTO v_role
  FROM public.user_roles ur
  WHERE ur.user_id = (SELECT auth.uid())
    AND ur.role IN ('ADMIN', 'MAIN_ADMIN')
  ORDER BY ur.role DESC
  LIMIT 1;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_region_id IS NULL THEN
    RAISE EXCEPTION 'Nie wybrano regionu';
  END IF;

  SELECT r.country_id, COALESCE(r.owner_country_id, r.country_id)
  INTO v_controller, v_owner
  FROM public.regions r
  WHERE r.id = p_region_id
  FOR UPDATE;

  IF v_controller IS NULL THEN
    RAISE EXCEPTION 'Nie znaleziono regionu';
  END IF;

  IF v_controller = v_owner THEN
    RAISE EXCEPTION 'Ten region nie jest obecnie okupowany';
  END IF;

  SELECT ro.event_type, ro.current_country_id, ro.occupied_at
  INTO v_latest_event_type, v_latest_country_id, v_occupied_at
  FROM public.region_occupations ro
  WHERE ro.region_id = p_region_id
  ORDER BY ro.occupied_at DESC, ro.id DESC
  LIMIT 1;

  IF v_latest_event_type IS DISTINCT FROM 'OCCUPATION'
     OR v_latest_country_id IS DISTINCT FROM v_controller THEN
    RAISE EXCEPTION 'Nie znaleziono aktywnej okupacji — odśwież panel i spróbuj ponownie';
  END IF;

  UPDATE public.regions
  SET country_id = v_owner,
      owner_country_id = v_owner
  WHERE id = p_region_id
    AND country_id = v_controller;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie udało się przywrócić właściciela regionu';
  END IF;

  INSERT INTO public.region_occupations (
    region_id, previous_country_id, current_country_id,
    event_type, occupied_at, actor_id
  )
  VALUES (
    p_region_id, v_controller, v_owner,
    'REVERT', now(), (SELECT auth.uid())
  );

  INSERT INTO public.admin_actions(action, country_id, details, actor_id)
  VALUES (
    'REVERT_REGION_OCCUPATION',
    v_owner,
    jsonb_build_object(
      'region_id', p_region_id,
      'restored_owner_country_id', v_owner,
      'previous_occupier_country_id', v_controller,
      'original_occupied_at', v_occupied_at,
      'reverted_at', now()
    ),
    (SELECT auth.uid())
  );

  RETURN jsonb_build_object(
    'ok', true,
    'region_id', p_region_id,
    'restored_country_id', v_owner,
    'previous_occupier_country_id', v_controller
  );
END;
$function$;

-- 22) NULL must not be interpreted as a rejection.
CREATE OR REPLACE FUNCTION public.admin_review_country_suggestion(p_id uuid, p_accept boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  s public.country_suggestions;
  v_country uuid;
BEGIN
  IF public.gameplay_lock_blocks() THEN
    RAISE EXCEPTION 'Rozgrywka jest tymczasowo zablokowana na czas Winter Fest';
  END IF;

  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_id IS NULL OR p_accept IS NULL THEN
    RAISE EXCEPTION 'Propozycja i decyzja administratora są wymagane';
  END IF;

  SELECT * INTO s
  FROM public.country_suggestions
  WHERE id = p_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono propozycji';
  END IF;

  IF s.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Propozycja została już rozpatrzona';
  END IF;

  IF p_accept THEN
    v_country := public.admin_create_country_for_user(s.user_id, s.name, '');

    UPDATE public.country_suggestions
    SET status = 'ACCEPTED',
        country_id = v_country,
        reviewed_by = auth.uid(),
        reviewed_at = now()
    WHERE id = p_id;
  ELSE
    UPDATE public.country_suggestions
    SET status = 'REJECTED',
        reviewed_by = auth.uid(),
        reviewed_at = now()
    WHERE id = p_id;

    INSERT INTO public.admin_actions(actor_id, action, details)
    VALUES (
      auth.uid(),
      'REJECT_COUNTRY_SUGGESTION',
      jsonb_build_object('name', s.name, 'user_id', s.user_id)
    );
  END IF;

  RETURN jsonb_build_object('ok', true, 'country_id', v_country);
END;
$function$;

-- 23) Make required JSON fields explicit and avoid raw integer-cast errors.
CREATE OR REPLACE FUNCTION public.admin_save_app_ui_setting(p_setting_key text, p_settings jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_sort_order text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Brak sesji';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_uid AND role IN ('ADMIN', 'MAIN_ADMIN')
  ) THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_setting_key IS NULL
     OR p_setting_key !~ '^(nav|page)\.[a-z0-9_-]+$'
     OR p_settings IS NULL
     OR jsonb_typeof(p_settings) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Nieprawidłowa konfiguracja UI';
  END IF;

  IF p_setting_key LIKE 'nav.%' THEN
    v_sort_order := p_settings->>'sort_order';

    IF length(btrim(COALESCE(p_settings->>'label', ''))) NOT BETWEEN 1 AND 40
       OR jsonb_typeof(p_settings->'visible') IS DISTINCT FROM 'boolean'
       OR v_sort_order IS NULL
       OR v_sort_order !~ '^[0-9]{1,3}$'
       OR v_sort_order::integer NOT BETWEEN 0 AND 999 THEN
      RAISE EXCEPTION 'Nieprawidłowe ustawienia pozycji menu';
    END IF;
  ELSIF p_setting_key LIKE 'page.%' THEN
    IF length(btrim(COALESCE(p_settings->>'title', ''))) NOT BETWEEN 1 AND 80
       OR length(COALESCE(p_settings->>'subtitle', '')) > 160 THEN
      RAISE EXCEPTION 'Nieprawidłowe ustawienia nagłówka';
    END IF;
  END IF;

  INSERT INTO public.app_ui_settings(setting_key, settings, updated_at, updated_by)
  VALUES (p_setting_key, p_settings, now(), v_uid)
  ON CONFLICT (setting_key) DO UPDATE
  SET settings = excluded.settings,
      updated_at = now(),
      updated_by = v_uid;
END;
$function$;

-- 26) Explicitly reject NULL percent/duration in both overloads.
CREATE OR REPLACE FUNCTION public.admin_start_income_bonus(p_percent numeric, p_hours numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role text;
  v_id uuid;
BEGIN
  IF public.gameplay_lock_blocks() THEN
    RAISE EXCEPTION 'Rozgrywka jest tymczasowo zablokowana na czas Winter Fest';
  END IF;

  SELECT role::text INTO v_role
  FROM public.user_roles
  WHERE user_id = auth.uid()
    AND role IN ('ADMIN', 'MAIN_ADMIN')
  ORDER BY role DESC
  LIMIT 1;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_percent IS NULL OR p_hours IS NULL
     OR p_percent <= 0 OR p_percent > 1000
     OR p_hours <= 0 OR p_hours > 720 THEN
    RAISE EXCEPTION 'Nieprawidłowy bonus lub czas';
  END IF;

  INSERT INTO public.economy_bonuses(percent, starts_at, ends_at, created_by)
  VALUES (p_percent, now(), now() + make_interval(hours => p_hours), auth.uid())
  RETURNING id INTO v_id;

  INSERT INTO public.admin_actions(action, details, actor_id)
  VALUES (
    'INCOME_BONUS',
    jsonb_build_object('bonus_id', v_id, 'percent', p_percent, 'hours', p_hours),
    auth.uid()
  );

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_start_income_bonus(
  p_percent numeric,
  p_hours numeric,
  p_country_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role text;
  v_id uuid;
BEGIN
  IF public.gameplay_lock_blocks() THEN
    RAISE EXCEPTION 'Rozgrywka jest tymczasowo zablokowana na czas Winter Fest';
  END IF;

  SELECT role::text INTO v_role
  FROM public.user_roles
  WHERE user_id = auth.uid()
    AND role IN ('ADMIN', 'MAIN_ADMIN')
  ORDER BY role DESC
  LIMIT 1;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_percent IS NULL OR p_hours IS NULL
     OR p_percent <= 0 OR p_percent > 1000
     OR p_hours <= 0 OR p_hours > 720 THEN
    RAISE EXCEPTION 'Nieprawidłowy bonus lub czas';
  END IF;

  IF p_country_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.countries WHERE id = p_country_id) THEN
    RAISE EXCEPTION 'Nie znaleziono państwa';
  END IF;

  INSERT INTO public.economy_bonuses(percent, starts_at, ends_at, created_by, country_id)
  VALUES (p_percent, now(), now() + make_interval(hours => p_hours), auth.uid(), p_country_id)
  RETURNING id INTO v_id;

  INSERT INTO public.admin_actions(action, country_id, details, actor_id)
  VALUES (
    'INCOME_BONUS',
    p_country_id,
    jsonb_build_object(
      'bonus_id', v_id,
      'percent', p_percent,
      'hours', p_hours,
      'country_id', p_country_id
    ),
    auth.uid()
  );

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$function$;

-- 28) Reject NULL activation state before attempting an UPDATE.
CREATE OR REPLACE FUNCTION public.admin_toggle_shop_item(p_code text, p_active boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_old boolean;
BEGIN
  IF public.gameplay_lock_blocks() THEN
    RAISE EXCEPTION 'Rozgrywka jest tymczasowo zablokowana na czas Winter Fest';
  END IF;

  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;

  IF p_code IS NULL OR btrim(p_code) = '' OR p_active IS NULL THEN
    RAISE EXCEPTION 'Kod produktu i stan aktywności są wymagane';
  END IF;

  SELECT active INTO v_old
  FROM public.shop_items
  WHERE code = p_code;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono produktu';
  END IF;

  UPDATE public.shop_items
  SET active = p_active
  WHERE code = p_code;

  INSERT INTO public.admin_actions(actor_id, action, details)
  VALUES (
    auth.uid(),
    'TOGGLE_SHOP_ITEM',
    jsonb_build_object(
      'code', p_code,
      'old', jsonb_build_object('active', v_old),
      'new', jsonb_build_object('active', p_active)
    )
  );

  RETURN jsonb_build_object('ok', true);
END;
$function$;

-- 39) Return a clear validation error for a missing device identifier.
CREATE OR REPLACE FUNCTION public.claim_device(p_device_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_bound_user_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_device_id IS NULL THEN
    RAISE EXCEPTION 'Device identifier is required';
  END IF;

  INSERT INTO public.device_account_bindings(device_id, user_id)
  VALUES (p_device_id, v_user_id)
  ON CONFLICT (device_id) DO NOTHING;

  SELECT user_id INTO v_bound_user_id
  FROM public.device_account_bindings
  WHERE device_id = p_device_id;

  RETURN v_bound_user_id = v_user_id;
END;
$function$;

COMMIT;

-- Verification checklist:
-- - Test reverting an occupied region: both regions and history should update;
--   actor_id must equal auth.uid().
-- - Test p_accept=NULL and missing/invalid nav JSON values.
-- - Test NULL bonus percent/hours for both RPC overloads.
-- - Test NULL p_active and NULL device UUID.
-- - Confirm existing grants remain unchanged (CREATE OR REPLACE preserves ACLs).
-- - Test on staging before any production deployment.
