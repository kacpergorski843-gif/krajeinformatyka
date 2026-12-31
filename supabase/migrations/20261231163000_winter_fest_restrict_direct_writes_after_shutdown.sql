-- Close direct table write paths after Winter Fest. RPC guards remain the primary
-- operation boundary; these restrictive RLS policies prevent direct authenticated
-- writes from bypassing them. Inventory remains readable but is not writable.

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
      'winter_fest_shutdown_insert_restrictive', t.relname);
    execute format('drop policy if exists %I on public.%I',
      'winter_fest_shutdown_update_restrictive', t.relname);
    execute format('drop policy if exists %I on public.%I',
      'winter_fest_shutdown_delete_restrictive', t.relname);

    execute format(
      'create policy %I on public.%I as restrictive for insert to authenticated with check (public.winter_fest_access_allowed())',
      'winter_fest_shutdown_insert_restrictive', t.relname
    );
    execute format(
      'create policy %I on public.%I as restrictive for update to authenticated using (public.winter_fest_access_allowed()) with check (public.winter_fest_access_allowed())',
      'winter_fest_shutdown_update_restrictive', t.relname
    );
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated using (public.winter_fest_access_allowed())',
      'winter_fest_shutdown_delete_restrictive', t.relname
    );

    execute format(
      'revoke truncate, trigger, references on table public.%I from anon, authenticated',
      t.relname
    );
  end loop;
end
$policies$;
