-- Winter Fest remains available through 2027-01-06 in Europe/Warsaw and closes at 2027-01-07 00:00.
-- Preserve the inventory and history; only cap event gameplay and event-derived effects.

update public.winter_fest_events
set ends_at = timestamptz '2027-01-06 23:00:00+00'
where id = 'winter_fest_2026';

-- Extend stale 2026-12-31 cutoffs to the last active event day.
-- The one-day 2026-12-31 gift claim is intentionally excluded.
do $$
declare
  r record;
  v_definition text;
begin
  for r in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname <> 'winter_fest_claim_december_31_entry_gift'
      and pg_get_functiondef(p.oid) like '%2026-12-31%'
  loop
    v_definition := pg_get_functiondef(r.oid);
    v_definition := replace(v_definition, 'date ''2026-12-31''', 'date ''2027-01-06''');
    execute v_definition;
  end loop;
end
$$;

-- No Winter Fest item may be placed after the event, including the legacy nuclear-plant exception.
do $$
declare
  v_definition text;
begin
  select pg_get_functiondef(p.oid)
    into v_definition
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'winter_fest_place_reward'
    and p.prokind = 'f'
  limit 1;

  if v_definition is null then
    raise exception 'Missing function public.winter_fest_place_reward';
  end if;

  v_definition := replace(
    v_definition,
    'if v_inv.item_id <> ''nuclear_plant'' and not public.winter_fest_access_allowed() then',
    'if not public.winter_fest_access_allowed() then'
  );

  if position('v_inv.item_id <> ''nuclear_plant''' in v_definition) > 0 then
    raise exception 'Could not remove the legacy nuclear-plant event-access exception';
  end if;

  execute v_definition;
end
$$;

-- Existing Winter Fest effects and event-created economy bonuses end with the event.
-- Their records and the inventory remain intact.
update public.winter_fest_effects e
set ends_at = least(e.ends_at, v.ends_at)
from public.winter_fest_events v
where v.id = 'winter_fest_2026'
  and e.event_id = v.id
  and e.ends_at > v.ends_at;

update public.economy_bonuses eb
set ends_at = least(eb.ends_at, v.ends_at)
from public.winter_fest_events v
where v.id = 'winter_fest_2026'
  and eb.ends_at > v.ends_at
  and (
    exists (
      select 1
      from public.winter_fest_region_titles rt
      where rt.economy_bonus_id = eb.id
    )
    or exists (
      select 1
      from public.winter_fest_country_titles ct
      where ct.country_id = eb.country_id
        and ct.title_id = 'holiday_expert'
        and ct.bonus_percent = eb.percent
        and ct.expires_at = eb.ends_at
    )
  );

-- The admin must decide when to release the gameplay lock; do not unlock it automatically.
do $unschedule$
begin
  if exists (
    select 1 from cron.job
    where jobname = 'winter_fest_release_gameplay_lock_2027'
  ) then
    perform cron.unschedule('winter_fest_release_gameplay_lock_2027');
  end if;
end
$unschedule$;

drop function if exists public.winter_fest_release_gameplay_lock_2027();
