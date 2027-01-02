-- REVIEW-ONLY PATCH — NOT APPLIED TO THE DATABASE.
-- Batch 4 (functions 61–80): keep terminal market-offer state consistent
-- and make invalid resource input fail with the intended validation message.
-- Guarded replacements abort if the live function body differs from expectations.

BEGIN;

-- A cancelled offer has no remaining quantity and therefore no remaining value.
DO $review$
DECLARE
  v_definition text;
  v_old text := 'update public.market_offers set status=''CANCELLED'',quantity_remaining=0 where id=p_offer_id;';
  v_new text := 'update public.market_offers set status=''CANCELLED'',quantity_remaining=0,total_price_remaining=0 where id=p_offer_id;';
BEGIN
  SELECT pg_get_functiondef('public.market_cancel_offer(uuid)'::regprocedure)
  INTO v_definition;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected market_cancel_offer update; refusing to patch';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

-- Expiry has the same terminal-state invariant as manual cancellation.
DO $review$
DECLARE
  v_definition text;
  v_old text := E'    SET status = ''EXPIRED'', quantity_remaining = 0\n    WHERE id = r.id;';
  v_new text := E'    SET status = ''EXPIRED'', quantity_remaining = 0, total_price_remaining = 0\n    WHERE id = r.id;';
BEGIN
  SELECT pg_get_functiondef('public.market_expire_offers()'::regprocedure)
  INTO v_definition;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected market_expire_offers update; refusing to patch';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

-- NULL bypasses "NOT IN" in SQL three-valued logic. Reject it explicitly
-- before the dynamic column lookup in both offer-creation variants.
DO $review$
DECLARE
  v_definition text;
  v_old text := 'if p_resource not in (''coal'',''oil'',''copper'',''iron'',''uranium'',''soldier_packs'',''tank_packs'',''missile_1'',''missile_2'',''missile_3'') then';
  v_new text := 'if p_resource is null or p_resource not in (''coal'',''oil'',''copper'',''iron'',''uranium'',''soldier_packs'',''tank_packs'',''missile_1'',''missile_2'',''missile_3'') then';
BEGIN
  SELECT pg_get_functiondef('public.market_create_offer(text,numeric,numeric)'::regprocedure)
  INTO v_definition;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected market_create_offer resource validation; refusing to patch';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

DO $review$
DECLARE
  v_definition text;
  v_old text := 'if p_resource not in (''coal'',''oil'',''copper'',''iron'',''uranium'',''soldier_packs'',''tank_packs'',''missile_1'',''missile_2'',''missile_3'') then';
  v_new text := 'if p_resource is null or p_resource not in (''coal'',''oil'',''copper'',''iron'',''uranium'',''soldier_packs'',''tank_packs'',''missile_1'',''missile_2'',''missile_3'') then';
BEGIN
  SELECT pg_get_functiondef('public.market_create_offer_total(text,numeric,numeric)'::regprocedure)
  INTO v_definition;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected market_create_offer_total resource validation; refusing to patch';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END;
$review$;

COMMIT;

-- Verification checklist:
-- - Cancelled and expired offers must have quantity_remaining = 0 and total_price_remaining = 0.
-- - Sold offers must retain the existing total-price settlement behavior.
-- - Invalid/NULL resource codes must raise "Nieobsługiwany towar" before dynamic SQL.
-- - Verify the seller UI no longer displays a stale remaining amount on cancelled/expired offers.
-- - Test in staging before production deployment.

-- Review notes:
-- - The current market UI uses market_create_offer_total and market_update_offer_total;
--   legacy unit-price write RPCs remain present but are not the current UI path.
-- - purchase_nuclear_plant has an idempotency key and a country row lock; keep both.
-- - reverse_last_daily_economy is destructive by design and correctly checks is_admin.
--   Do not run it as part of review/testing.
-- - No live offer rows were present in the read-only status consistency check at review time.
