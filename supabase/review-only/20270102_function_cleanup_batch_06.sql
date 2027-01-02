-- REVIEW-ONLY PATCH — NOT APPLIED TO THE DATABASE.
-- Batch 6 (functions 101–120).
-- Adds explicit validation for NULL values that currently bypass compound IF
-- predicates under SQL three-valued logic and otherwise surface as raw
-- NOT NULL constraint errors. No gameplay or reward values are changed.

BEGIN;

-- 104) Loot reward: name, type and weight are required by the table schema.
DO $review$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_admin_save_loot_reward(text,text,text,numeric,jsonb,boolean)'::regprocedure) INTO d;
  IF position('if p_id is null or p_id !~' IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected save_loot_reward validation; refusing to patch';
  END IF;
  d := replace(d,
    'if p_id is null or p_id !~',
    'if p_id is null or p_name is null or p_reward_type is null or p_weight is null or p_id !~');
  EXECUTE d;
END;
$review$;

-- 105) Mission: enum and reward fields are NOT NULL in winter_fest_missions.
DO $review$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_admin_save_mission(text,text,text,text,text,integer,integer,boolean,date)'::regprocedure) INTO d;
  IF position('if p_mission_type not in' IN d) = 0 OR position('if p_verification not in' IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected save_mission validation; refusing to patch';
  END IF;
  d := replace(d, 'if p_mission_type not in', 'if p_mission_type is null or p_mission_type not in');
  d := replace(d, 'if p_verification not in', 'if p_verification is null or p_verification not in');
  d := replace(d,
    'if p_snowflakes_reward < 0 or p_candy_reward < 0',
    'if p_snowflakes_reward is null or p_candy_reward is null or p_snowflakes_reward < 0 or p_candy_reward < 0');
  EXECUTE d;
END;
$review$;

-- 106) Quiz question: reject NULL question/options/correct answer explicitly.
DO $review$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_admin_save_quiz_question(uuid,text,jsonb,smallint,boolean)'::regprocedure) INTO d;
  IF position('if length(trim(p_question)) not between 5 and 500' IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected save_quiz_question validation; refusing to patch';
  END IF;
  d := replace(d,
    'if length(trim(p_question)) not between 5 and 500',
    'if p_question is null or p_options is null or p_correct_option is null or length(trim(p_question)) not between 5 and 500');
  EXECUTE d;
END;
$review$;

-- 107) Shop item: name and primary currency are required. Secondary currency
-- is required only when a secondary price is actually charged.
DO $review$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_admin_save_shop_item(text,text,text,bigint,text,bigint,text,text,boolean,jsonb)'::regprocedure) INTO d;
  IF position('if p_id is null' IN d) = 0 OR position('p_currency not in (' IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected save_shop_item validation; refusing to patch';
  END IF;
  d := replace(d, 'if p_id is null', 'if p_id is null or p_name is null');
  d := replace(d, 'or p_currency not in (', 'or p_currency is null or p_currency not in (');
  d := replace(d,
    'p_secondary_currency not in (',
    'p_secondary_currency is null or p_secondary_currency not in (');
  EXECUTE d;
END;
$review$;

-- 108) Country wallet: NULL currency currently bypasses NOT IN.
DO $review$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_admin_set_country_wallet(uuid,text,bigint,text,text)'::regprocedure) INTO d;
  IF position('or p_currency not in (' IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected set_country_wallet validation; refusing to patch';
  END IF;
  d := replace(d, 'or p_currency not in (', 'or p_currency is null or p_currency not in (');
  EXECUTE d;
END;
$review$;

-- 113) Voting: reject NULL session and vote values with a domain-level error,
-- rather than relying on lookup fall-through / the table's NOT NULL constraint.
DO $review$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_cast_vote(uuid,text)'::regprocedure) INTO d;
  IF position('if v_user is null then raise exception' IN d) = 0
     OR position('if p_vote_value not in (' IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected cast_vote validation; refusing to patch';
  END IF;
  d := replace(d,
    'if v_user is null then raise exception',
    'if p_session_id is null then raise exception ''Wybierz aktywność''; end if;\n if v_user is null then raise exception');
  d := replace(d,
    'if p_vote_value not in (',
    'if p_vote_value is null or p_vote_value not in (');
  EXECUTE d;
END;
$review$;

COMMIT;

-- Verification checklist:
-- - NULL required fields in loot reward, mission, quiz question and shop item
--   return the corresponding validation exception, not raw database errors.
-- - A NULL secondary currency is rejected only when secondary_price > 0;
--   no-secondary-price items retain their existing behavior.
-- - Country wallet rejects a NULL currency before reading/updating the wallet.
-- - cast_vote rejects NULL session_id and vote_value before insert.
-- - Existing ADMIN/MAIN_ADMIN checks and authenticated-only EXECUTE ACLs remain.
-- - winter_fest_admin_set_quiz_visibility intentionally maps NULL to false;
--   this explicit coalesce behavior is preserved.
-- - No ACL, event window, reward amount, currency amount, or game rule is changed.
