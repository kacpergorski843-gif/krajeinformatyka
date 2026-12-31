-- Apply the shutdown read policy to every Winter Fest table, including tables
-- introduced after the original shutdown migration. The player's own inventory
-- remains readable; no other Winter Fest table remains readable after the deadline.

do $policies$
declare
  t record;
  policy_expression text;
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

    if t.relname = 'winter_fest_inventory' then
      policy_expression := '(public.winter_fest_access_allowed() OR user_id = (select auth.uid()))';
    else
      policy_expression := 'public.winter_fest_access_allowed()';
    end if;

    execute format(
      'create policy %I on public.%I as restrictive for select to authenticated using (%s)',
      'winter_fest_access_window_restrictive',
      t.relname,
      policy_expression
    );
  end loop;
end
$policies$;
