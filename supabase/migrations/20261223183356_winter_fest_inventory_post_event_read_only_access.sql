drop policy if exists winter_fest_access_window on public.winter_fest_inventory;

create policy winter_fest_inventory_access_window_insert
  on public.winter_fest_inventory
  as restrictive
  for insert
  to authenticated
  with check (public.winter_fest_access_allowed());

create policy winter_fest_inventory_access_window_update
  on public.winter_fest_inventory
  as restrictive
  for update
  to authenticated
  using (public.winter_fest_access_allowed())
  with check (public.winter_fest_access_allowed());

create policy winter_fest_inventory_access_window_delete
  on public.winter_fest_inventory
  as restrictive
  for delete
  to authenticated
  using (public.winter_fest_access_allowed());
