-- After the Winter Fest deadline, require the main administrator for every read and RPC.
-- Keep all historical data; this migration changes access only.

do $policies$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public'
      and c.relkind='r'
      and c.relname like 'winter_fest%'
      and c.relrowsecurity
  loop
    execute format('drop policy if exists %I on public.%I',
      'winter_fest_access_window_restrictive', t.relname);
    execute format(
      'create policy %I on public.%I as restrictive for select to authenticated using (public.winter_fest_access_allowed())',
      'winter_fest_access_window_restrictive', t.relname
    );
  end loop;
end
$policies$;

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
    where n.nspname='public'
      and p.proname like 'winter_fest%'
      and p.prosecdef
      and p.prorettype <> 'trigger'::regtype
      and p.proname <> 'winter_fest_access_allowed'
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
