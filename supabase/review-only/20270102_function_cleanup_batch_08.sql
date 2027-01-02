-- REVIEW-ONLY PATCH — NOT APPLIED TO THE DATABASE.
-- Batch 8 (functions 141–148).
-- Fixes NULL validation and an idempotency ordering bug in country gift opening.
-- No reward values, event dates, gameplay rules or ACLs are changed.

BEGIN;

-- 141) A NULL approval flag currently follows the ELSE branch and silently
-- rejects the submission. Require an explicit administrator decision.
DO $review$
DECLARE d text;
  v_old text := E' if uid is null or not exists(select 1 from public.user_roles where user_id=uid and role in (''ADMIN'',''MAIN_ADMIN'')) then raise exception ''Brak uprawnień administratora''; end if;';
  v_new text := E' if uid is null or not exists(select 1 from public.user_roles where user_id=uid and role in (''ADMIN'',''MAIN_ADMIN'')) then raise exception ''Brak uprawnień administratora''; end if;\n if p_submission_id is null or p_approve is null then raise exception ''Wybierz zgłoszenie i decyzję''; end if;';
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_review_submission(uuid,boolean,text)'::regprocedure) INTO d;
  IF position(v_old IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected review_submission definition; refusing to patch';
  END IF;
  d := replace(d, v_old, v_new);
  EXECUTE d;
END;
$review$;

-- 142) Check the idempotency key BEFORE consuming the country's gift and
-- creating/incrementing a personal gift. Previously the inner open_gift_bag
-- returned "already_opened" only after the outer function had moved another
-- gift from country inventory to personal inventory.
DO $review$
DECLARE d text;
  v_old text := E'  if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception ''Nieprawidłowy klucz operacji''; end if;\\n  select country_id into v_user_country from public.profiles where id=v_user;';
  v_new text := E'  if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception ''Nieprawidłowy klucz operacji''; end if;\\n  perform pg_advisory_xact_lock(hashtextextended(''winter_fest_country_gift:'' || v_user::text || '':'' || p_idempotency_key, 0));\\n  select country_id into v_user_country from public.profiles where id=v_user;\\n  if v_user_country is null or v_user_country is distinct from p_country_id then raise exception ''Nie masz dostępu do ekwipunku tego kraju''; end if;\\n\\n  if exists (select 1 from public.winter_fest_gift_openings where event_id=''winter_fest_2026'' and user_id=v_user and idempotency_key=p_idempotency_key) then\\n    return (select jsonb_build_object(''status'',''already_opened'',''opening_id'',id,''rewards'',rewards,''source_country_id'',p_country_id)\\n      from public.winter_fest_gift_openings where event_id=''winter_fest_2026'' and user_id=v_user and idempotency_key=p_idempotency_key);\\n  end if;';
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_open_country_gift(uuid,text)'::regprocedure) INTO d;
  IF position(v_old IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected open_country_gift idempotency block; refusing to patch';
  END IF;
  d := replace(d, v_old, v_new);
  EXECUTE d;
END;
$review$;

-- 144) NULL p_answers bypasses the compound JSON validation because
-- jsonb_typeof(NULL) and jsonb_array_length(NULL) are NULL, then fails later
-- in jsonb_array_elements. Validate both RPC arguments explicitly.
DO $review$
DECLARE d text;
  v_old text := E'  if u is null then raise exception ''Wymagane logowanie''; end if;\n  select * into s';
  v_new text := E'  if u is null then raise exception ''Wymagane logowanie''; end if;\n  if p_session_id is null or p_answers is null or jsonb_typeof(p_answers) is distinct from ''array'' then\n    raise exception ''Odpowiedz na wszystkie pytania'';\n  end if;\n  select * into s';
BEGIN
  SELECT pg_get_functiondef('public.winter_fest_submit_country_quiz(uuid,jsonb)'::regprocedure) INTO d;
  IF position(v_old IN d) = 0 THEN
    RAISE EXCEPTION 'Unexpected submit_country_quiz validation; refusing to patch';
  END IF;
  d := replace(d, v_old, v_new);
  EXECUTE d;
END;
$review$;

COMMIT;

-- Verification checklist:
-- - review_submission rejects NULL p_approve rather than silently rejecting
--   a pending submission; NULL submission ID gets a clear validation error.
-- - Repeating open_country_gift with the same idempotency key returns the
--   original opening result before changing either inventory table.
-- - A repeated country gift request does not consume another country gift and
--   does not increment the user's personal gift quantity.
-- - submit_country_quiz rejects NULL session IDs and NULL/non-array answers
--   with the existing user-facing validation message.
-- - Test concurrent/retry behavior in staging, including two simultaneous
--   requests using the same idempotency key, before production rollout.
-- - winter_fest_submit_mission proof normalization, quiz scoring, reward
--   calculations and item-use effects remain unchanged.
