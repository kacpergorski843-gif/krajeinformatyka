-- Shut down the remaining Winter Fest effects that are consumed by normal game functions.
-- Keep their records and inventory intact; only stop their gameplay impact at the event deadline.

do $external_rpc_guards$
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
    where n.nspname='public'
      and p.oid in (
        'public.launch_reindeer_rocket(uuid,uuid,uuid[])'::regprocedure,
        'public.purchase_nuclear_plant(text)'::regprocedure
      )
      and p.prosecdef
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
$external_rpc_guards$;

do $economy_guard$
declare
  f record;
  d text;
  old_clause text := 'from public.winter_fest_placements where country_id=r.country_id';
  new_clause text := 'from public.winter_fest_placements where public.winter_fest_access_allowed() and country_id=r.country_id';
begin
  select p.oid, pg_get_functiondef(p.oid) as definition
    into f
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.oid='public.run_daily_economy(date)'::regprocedure;
  d := replace(f.definition, old_clause, new_clause);
  if d = f.definition then
    raise exception 'Could not disable Winter Fest placements in run_daily_economy';
  end if;
  execute d;
end
$economy_guard$;

do $missile_guard$
declare
  f record;
  d text;
  old_clause text := 'where e.metadata->>''country_id'' = v_region.country_id::text';
  new_clause text := 'where public.winter_fest_access_allowed() and e.metadata->>''country_id'' = v_region.country_id::text';
begin
  select p.oid, pg_get_functiondef(p.oid) as definition
    into f
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.oid='public.launch_missile(uuid,text,uuid,uuid[],text)'::regprocedure;
  d := replace(f.definition, old_clause, new_clause);
  if d = f.definition then
    raise exception 'Could not disable Winter Fest snow-fort effect in launch_missile';
  end if;
  execute d;
end
$missile_guard$;
