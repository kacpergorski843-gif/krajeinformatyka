-- Close Winter Fest for every role at 2027-01-07 00:00 Europe/Warsaw.
-- Preserve inventory reads for each owner; block all other event reads and operations.
-- Make event-linked triggers inert after shutdown, without aborting normal game writes.

update public.winter_fest_events
set ends_at = '2027-01-06 23:00:00+00'::timestamptz,
    timezone = 'Europe/Warsaw',
    updated_at = now()
where id = 'winter_fest_2026';

do $assert_event$
begin
  if (select count(*) from public.winter_fest_events where id='winter_fest_2026' and ends_at='2027-01-06 23:00:00+00'::timestamptz) <> 1 then
    raise exception 'Winter Fest event row missing or end time update failed';
  end if;
end
$assert_event$;

create or replace function public.winter_fest_access_allowed()
returns boolean
language sql
stable
security definer
set search_path to 'public', 'auth'
as $function$
  select now() < coalesce(
    (select e.ends_at from public.winter_fest_events e where e.id = 'winter_fest_2026'),
    '-infinity'::timestamptz
  );
$function$;

do $rpc_guards$
declare
  f record;
  d text;
  marker text := E'\nbegin\n';
  guard_text text := E'  if not public.winter_fest_access_allowed() then\n    raise exception ''Winter Fest został zakończony'';\n  end if;\n';
  pos integer;
begin
  for f in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace
    join pg_language l on l.oid=p.prolang
    where n.nspname='public'
      and p.proname like 'winter_fest%'
      and p.prosecdef
      and p.prorettype <> 'trigger'::regtype
      and p.proname <> 'winter_fest_access_allowed'
      and l.lanname='plpgsql'
      and position('winter_fest_access_allowed' in lower(pg_get_functiondef(p.oid)))=0
  loop
    d := pg_get_functiondef(f.oid);
    pos := position(marker in lower(d));
    if pos=0 then
      raise exception 'Cannot safely add shutdown guard to %.%', f.proname, f.args;
    end if;
    d := substring(d from 1 for pos + length(marker) - 1)
      || guard_text
      || substring(d from pos + length(marker));
    execute d;
  end loop;
end
$rpc_guards$;

do $quiz_ranking_guard$
declare
  f record;
  d text;
  old_clause text := 'where s.event_id = ''winter_fest_2026''';
  new_clause text := 'where public.winter_fest_access_allowed() and s.event_id = ''winter_fest_2026''';
begin
  select p.oid, pg_get_functiondef(p.oid) as definition
    into f
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.oid='public.winter_fest_get_quiz_rankings(integer)'::regprocedure;
  d := replace(f.definition, old_clause, new_clause);
  if d = f.definition then
    raise exception 'Could not add shutdown guard to winter_fest_get_quiz_rankings';
  end if;
  execute d;
end
$quiz_ranking_guard$;

do $trigger_guards$
declare
  f record;
  d text;
  marker text := E'\nbegin\n';
  guard_text text := E'  if not public.winter_fest_access_allowed() then\n    if tg_op = ''DELETE'' then\n      return old;\n    end if;\n    return new;\n  end if;\n';
  pos integer;
begin
  for f in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public'
      and p.proname like 'winter_fest%'
      and p.prorettype='trigger'::regtype
      and p.proname <> 'winter_fest_enforce_access_window'
      and position('winter_fest_access_allowed' in lower(pg_get_functiondef(p.oid)))=0
  loop
    d := pg_get_functiondef(f.oid);
    pos := position(marker in lower(d));
    if pos=0 then
      raise exception 'Cannot safely disable Winter Fest trigger %.%', f.proname, f.args;
    end if;
    d := substring(d from 1 for pos + length(marker) - 1)
      || guard_text
      || substring(d from pos + length(marker));
    execute d;
  end loop;
end
$trigger_guards$;
