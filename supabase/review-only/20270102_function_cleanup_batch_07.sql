-- REVIEW-ONLY PATCH — NOT APPLIED TO THE DATABASE.
-- Batch 7 (functions 121–140).
-- Fixes two confirmed edge cases without changing Winter Fest rules.

BEGIN;

-- 112) Serialize Winter Ruler assignment at country level.
-- Locking only the selected region is insufficient: two simultaneous requests
-- can lock different regions of the same country, both pass the country-wide
-- "already has a Winter Ruler" check, and both consume an inventory item.
-- The country row is the common serialization point for all regions.
DO $review$
DECLARE d text;
  v_old text := E'  if v_country is null then raise exception ''Najpierw przypisz państwo do konta''; end if;\n  select country_id into v_region_country';
  v_new text := E'  if v_country is null then raise exception ''Najpierw przypisz państwo do konta''; end if;\n  perform 1 from public.countries where id = v_country for update;\n  if not found then raise exception ''Nie znaleziono państwa''; end if;\n  select country_id into v_region_country';
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_assign_winter_ruler(uuid,uuid)'::regprocedure) INTO d;
  IF position(v_old IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected assign_winter_ruler definition; refusing to patch';
  END IF;
  d := replace(d, v_old, v_new);
  EXECUTE d;
END;
$review$;

-- 134) Reject missing activity/session timing fields before evaluating
-- comparisons. SQL NULL comparisons yield NULL, which does not enter IF.
DO $review$
DECLARE d text;
  v_old text := E' if p_activity not in (''snowman'',''santa_boss'') or p_ends_at<=p_starts_at then raise exception ''Nieprawidłowa sesja''; end if;';
  v_new text := E' if p_activity is null or p_session_date is null or p_starts_at is null or p_ends_at is null\n    or p_activity not in (''snowman'',''santa_boss'') or p_ends_at<=p_starts_at then\n   raise exception ''Nieprawidłowa sesja'';\n end if;';
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_open_activity(text,date,timestamptz,timestamptz)'::regprocedure) INTO d;
  IF position(v_old IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected open_activity validation; refusing to patch';
  END IF;
  d := replace(d, v_old, v_new);
  EXECUTE d;
END;
$review$;

COMMIT;

-- Verification checklist:
-- - Concurrent assignments to two different regions of one country serialize
--   on the country row; only one assignment can pass the country-wide check.
-- - Missing country row fails before inserting a title or consuming inventory.
-- - open_activity rejects NULL activity, session date, start or end timestamp
--   with the existing "Nieprawidłowa sesja" message.
-- - Valid session types, target vote counts, upsert behavior and event rules
--   remain unchanged.
-- - Staging concurrency test required before production rollout.
