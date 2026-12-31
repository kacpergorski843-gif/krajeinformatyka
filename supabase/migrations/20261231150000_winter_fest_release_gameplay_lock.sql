-- The gameplay lock was enabled specifically for Winter Fest on 2026-12-23.
-- Release it at the event deadline so normal gameplay resumes. Preserve a newer
-- manual maintenance change by only clearing the original unchanged setting.

create or replace function public.winter_fest_release_gameplay_lock_2027()
returns void
language plpgsql
security definer
set search_path to 'public', 'cron'
as $function$
begin
  update public.app_maintenance_mode
  set gameplay_lock = false,
      updated_at = now()
  where id = 1
    and gameplay_lock = true
    and updated_at = '2026-12-23 18:35:05.595041+00'::timestamptz;

  perform cron.unschedule('winter_fest_release_gameplay_lock_2027');
end;
$function$;

revoke all on function public.winter_fest_release_gameplay_lock_2027() from public, anon, authenticated;
grant execute on function public.winter_fest_release_gameplay_lock_2027() to postgres;

do $schedule$
begin
  if exists (select 1 from cron.job where jobname = 'winter_fest_release_gameplay_lock_2027') then
    perform cron.unschedule('winter_fest_release_gameplay_lock_2027');
  end if;
  perform cron.schedule(
    'winter_fest_release_gameplay_lock_2027',
    '0 23 6 1 *',
    'select public.winter_fest_release_gameplay_lock_2027();'
  );
end
$schedule$;
