-- Permanently retire bilateral recurring agreements.
-- Production inventory verified both tables currently contain zero rows.
DO $$
DECLARE
  v_job_id bigint;
BEGIN
  FOR v_job_id IN
    SELECT jobid FROM cron.job
    WHERE jobname = 'bilateral-agreements-warsaw-20'
  LOOP
    PERFORM cron.unschedule(v_job_id);
  END LOOP;
END
$$;

DROP FUNCTION IF EXISTS public.admin_cancel_bilateral_agreement(uuid);
DROP FUNCTION IF EXISTS public.admin_create_bilateral_agreement(uuid, uuid, text, numeric, text, numeric, integer, date);
DROP FUNCTION IF EXISTS public.admin_create_bilateral_agreement_v2(uuid, uuid, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, integer, date);
DROP FUNCTION IF EXISTS public.run_bilateral_agreements(date);

DROP TABLE IF EXISTS public.bilateral_agreement_runs;
DROP TABLE IF EXISTS public.bilateral_agreements;

NOTIFY pgrst, 'reload schema';
