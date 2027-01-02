-- REVIEW-ONLY PATCH — NOT APPLIED TO THE DATABASE.
-- Batch 5 (functions 81–100): explicit NULL validation, serialized
-- country-suggestion submission, and lock the region before authorization
-- in building upgrades. Guarded replacements abort on unexpected definitions.

BEGIN;

-- 81) Reject NULL resource identifiers before NOT IN / dynamic SQL.
DO $review$
DECLARE v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.transfer_military(uuid,uuid,text,numeric,uuid,uuid)'::regprocedure)
  INTO v_definition;
  IF position('if p_resource not in (' IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected transfer_military resource validation; refusing to patch';
  END IF;
  v_definition := replace(v_definition,
    'if p_resource not in (',
    'if p_resource is null or p_resource not in (');
  EXECUTE v_definition;
END;
$review$;

DO $review$
DECLARE v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.transfer_resource(uuid,uuid,text,numeric)'::regprocedure)
  INTO v_definition;
  IF position('if p_resource not in (' IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected transfer_resource resource validation; refusing to patch';
  END IF;
  v_definition := replace(v_definition,
    'if p_resource not in (',
    'if p_resource is null or p_resource not in (');
  EXECUTE v_definition;
END;
$review$;

-- 84) Validate target and enum role before deleting/replacing role rows.
DO $review$
DECLARE v_definition text;
  v_old text := E'  if p_user_id = auth.uid() then raise exception ''Nie możesz zmienić własnych uprawnień''; end if;';
  v_new text := E'  if p_user_id is null or p_role is null then\n    raise exception ''Wybierz użytkownika i rolę'';\n  end if;\n  if not exists (select 1 from auth.users where id = p_user_id) then\n    raise exception ''Nie znaleziono użytkownika'';\n  end if;\n  if p_user_id = auth.uid() then raise exception ''Nie możesz zmienić własnych uprawnień''; end if;';
BEGIN
  SELECT pg_get_functiondef('public.set_user_role(uuid,public.app_role)'::regprocedure)
  INTO v_definition;
  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected set_user_role validation; refusing to patch';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

-- 86) Lock the caller's profile while checking/creating a pending suggestion.
-- Concurrent calls by the same user now serialize on this profile row.
DO $review$
DECLARE v_definition text;
  v_old_decl text := 'DECLARE v_id uuid;';
  v_new_decl text := 'DECLARE v_id uuid; v_country_id uuid;';
  v_old_check text := E'  IF EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND country_id IS NOT NULL) THEN\n    RAISE EXCEPTION ''Masz już przypisane państwo'';\n  END IF;';
  v_new_check text := E'  SELECT country_id INTO v_country_id\n  FROM public.profiles WHERE id = auth.uid() FOR UPDATE;\n  IF NOT FOUND THEN RAISE EXCEPTION ''Nie znaleziono profilu''; END IF;\n  IF v_country_id IS NOT NULL THEN\n    RAISE EXCEPTION ''Masz już przypisane państwo'';\n  END IF;';
BEGIN
  SELECT pg_get_functiondef('public.suggest_country(text,text)'::regprocedure)
  INTO v_definition;
  IF position(v_old_decl IN v_definition) = 0 OR position(v_old_check IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected suggest_country definition; refusing to patch';
  END IF;
  v_definition := replace(v_definition, v_old_decl, v_new_decl);
  v_definition := replace(v_definition, v_old_check, v_new_check);
  EXECUTE v_definition;
END;
$review$;

-- 83) NULL is not a valid explicit run date. Reject before constructing
-- the advisory-lock key or inserting an economy run.
DO $review$
DECLARE v_definition text;
  v_old text := E'  if auth.uid() is null and current_user <> ''postgres'' then';
  v_new text := E'  if p_run_date is null then\n    raise exception ''Data cyklu jest wymagana'';\n  end if;\n\n  if auth.uid() is null and current_user <> ''postgres'' then';
BEGIN
  SELECT pg_get_functiondef('public.run_daily_economy(date)'::regprocedure)
  INTO v_definition;
  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected run_daily_economy authorization block; refusing to patch';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

-- 91) Lock the region row before reading its owner and authorizing the upgrade.
-- This serializes the authorization check against concurrent region ownership changes.
DO $review$
DECLARE v_definition text;
  v_old text := E'  select country_id into v_country\n  from public.regions\n  where id = p_region_id;';
  v_new text := E'  select country_id into v_country\n  from public.regions\n  where id = p_region_id\n  for update;';
BEGIN
  SELECT pg_get_functiondef('public.upgrade_building_in_slot(uuid,smallint,text)'::regprocedure)
  INTO v_definition;
  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected upgrade_building_in_slot region lookup; refusing to patch';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

-- 94/95) Explicitly reject NULL currency and amount values. Without this,
-- SQL three-valued logic lets NULL bypass the compound IF validation.
DO $review$
DECLARE v_definition text;
  v_old text := 'p_currency not in (''snowflakes'',''candy_canes'') or p_amount=0';
  v_new text := 'p_currency is null or p_currency not in (''snowflakes'',''candy_canes'') or p_amount is null or p_amount=0';
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_admin_adjust_country_wallet(uuid,text,bigint,text,text)'::regprocedure)
  INTO v_definition;
  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected country wallet validation; refusing to patch';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

DO $review$
DECLARE v_definition text;
  v_old text := 'p_currency not in (''snowflakes'',''candy_canes'') or p_amount=0';
  v_new text := 'p_currency is null or p_currency not in (''snowflakes'',''candy_canes'') or p_amount is null or p_amount=0';
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_admin_adjust_wallet(uuid,text,bigint,text,text)'::regprocedure)
  INTO v_definition;
  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected player wallet validation; refusing to patch';
  END IF;
  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

COMMIT;

-- Verification checklist:
-- - Transfer NULL resource codes must produce the normal unsupported-resource error.
-- - set_user_role rejects NULL and nonexistent auth.users IDs before changing role rows.
-- - Concurrent suggest_country calls by one user serialize; only one pending suggestion
--   can be created through this RPC. A separate unique index may be warranted if other
--   write paths can insert suggestions directly; no such index was found in the inspected schema.
-- - upgrade_building_in_slot holds the region lock throughout owner authorization and upgrade.
-- - run_daily_economy(NULL) fails with a clear validation message before advisory locking.
-- - Both wallet adjustment functions reject NULL currency/amount with their normal validation.
-- - Test in staging before production deployment.

-- Review notes:
-- - transfer_resource's infinite-source behavior for the two test countries is preserved.
-- - transfer_military's OPL region ownership checks and ordered country locks are preserved.
-- - run_bilateral_agreements intentionally treats NULL date as today's Warsaw date.
-- - run_daily_economy's manual admin cycle semantics are not changed.
-- - Winter Fest functions retain their current event-window, role, idempotency and balance rules.
