-- REVIEW-ONLY PATCH — NOT APPLIED TO THE DATABASE.
-- Batch 3 (functions 41–60): narrowly scoped correctness fixes.
-- Uses guarded function-definition replacements to preserve unrelated function logic and ACLs.

BEGIN;

-- 55) NULL currently falls through the PL/pgSQL "NOT IN" check (UNKNOWN),
-- then CASE treats it as V2. Reject it before choosing the test country.
DO $review$
DECLARE
  v_definition text;
  v_old text := '  if p_target = ''ORIGINAL'' then';
  v_new text := E'  if p_target is null then\n    raise exception ''Nie wybrano środowiska testowego'';\n  end if;\n\n  if p_target = ''ORIGINAL'' then';
BEGIN
  SELECT pg_get_functiondef('public.main_admin_switch_test_country(text)'::regprocedure)
  INTO v_definition;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected main_admin_switch_test_country definition; refusing to patch';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

-- 51) A missile-3 attack in a region with no eligible factories/mines currently
-- consumes a missile and records a hit with an empty target list. Require a target.
-- Also reject a NULL missile code explicitly instead of relying on three-valued logic.
DO $review$
DECLARE
  v_definition text;
  v_old_code text := '  if p_missile_code not in (''missile_1'',''missile_2'',''missile_3'') then';
  v_new_code text := '  if p_missile_code is null or p_missile_code not in (''missile_1'',''missile_2'',''missile_3'') then';
  v_old_targets text := E'    select coalesce(array_agg(s.id), ''{}'') into v_targets\n    from public.region_slots s\n    where s.region_id = p_region_id\n      and ((p_mode = ''factories'' and s.building::text like ''factory_%'')\n        or (p_mode = ''mines'' and s.building::text like ''mine_%''));';
  v_new_targets text := v_old_targets || E'\n    if coalesce(array_length(v_targets, 1), 0) = 0 then\n      raise exception ''W wybranym regionie nie ma obiektów tego typu'';\n    end if;';
BEGIN
  SELECT pg_get_functiondef('public.launch_missile(uuid,text,uuid,uuid[],text)'::regprocedure)
  INTO v_definition;

  IF position(v_old_code IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected launch_missile missile validation; refusing to patch';
  END IF;
  IF position(v_old_targets IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected launch_missile target selection; refusing to patch';
  END IF;

  v_definition := replace(v_definition, v_old_code, v_new_code);
  v_definition := replace(v_definition, v_old_targets, v_new_targets);
  EXECUTE v_definition;
END;
$review$;

COMMIT;

-- Verification checklist:
-- - main_admin_switch_test_country(NULL) must raise and must not change profile/session.
-- - ORIGINAL, V1 and V2 must retain their current behavior for MAIN_ADMIN.
-- - missile_3 with factories/mines absent must raise without consuming arsenal or writing logs.
-- - missile_1 and missile_2 targeting, AA interception, snow-fort protection and salvo behavior
--   must remain unchanged.
-- - Recheck app/RPC callers and test in staging before production deployment.

-- Review notes (not code changes):
-- - demolish_slot bases refunds on the current shop_items cost and whether the country has
--   any ECONOMY transaction since built_at. This may be intentional policy, but it is not
--   a per-building production check; changing it would alter refund rules.
-- - market_buy_total deliberately requires the full remaining offer quantity. The UI enforces
--   the same rule; do not convert it to partial purchases without changing the product contract.
-- - market_sales buyer/seller FKs intentionally preserve market history and can block country
--   deletion. This ties back to the dependency issue found in batch 1.
