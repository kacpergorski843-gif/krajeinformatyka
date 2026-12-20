do $$
declare t text;
begin
  foreach t in array array['winter_fest_transactions','winter_fest_claims','winter_fest_gift_openings'] loop
    if not exists (
      select 1 from pg_policies
      where schemaname='public' and tablename=t and policyname='winter_fest_admin_history_read'
    ) then
      execute format(
        'create policy winter_fest_admin_history_read on public.%I for select to authenticated using (exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid()) and ur.role in (''ADMIN'',''MAIN_ADMIN'')))',
        t
      );
    end if;
  end loop;
end $$;