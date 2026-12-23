create or replace function public.winter_fest_access_allowed()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    now() < coalesce(
      (select e.ends_at from public.winter_fest_events e where e.id = 'winter_fest_2026'),
      '-infinity'::timestamptz
    )
    or exists (
      select 1
      from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.role = 'MAIN_ADMIN'
    );
$$;

revoke all on function public.winter_fest_access_allowed() from public;
grant execute on function public.winter_fest_access_allowed() to authenticated;

create or replace function public.winter_fest_enforce_access_window()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.winter_fest_access_allowed() then
    raise exception 'Winter Fest został zakończony';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relname like 'winter_fest%'
      and c.relrowsecurity
  loop
    execute format('drop policy if exists winter_fest_access_window on public.%I', t.relname);
    execute format(
      'create policy winter_fest_access_window on public.%I as restrictive for all to authenticated using (public.winter_fest_access_allowed()) with check (public.winter_fest_access_allowed())',
      t.relname
    );
    execute format('drop trigger if exists winter_fest_access_window on public.%I', t.relname);
    execute format(
      'create trigger winter_fest_access_window before insert or update or delete on public.%I for each row execute function public.winter_fest_enforce_access_window()',
      t.relname
    );
  end loop;
end;
$$;

create or replace function public.winter_fest_enforce_elf_country_limit()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_country uuid;
  v_active_count integer;
begin
  if new.event_id <> 'winter_fest_2026' or new.effect_type <> 'extra_war_vote' then
    return new;
  end if;

  v_country := nullif(new.metadata->>'country_id', '')::uuid;
  if v_country is null then
    raise exception 'Elf wymaga przypisanego państwa';
  end if;

  perform 1 from public.countries where id = v_country for update;

  select count(*) into v_active_count
  from public.winter_fest_effects e
  where e.event_id = 'winter_fest_2026'
    and e.effect_type = 'extra_war_vote'
    and e.metadata->>'country_id' = v_country::text
    and e.starts_at <= now()
    and e.ends_at > now();

  if v_active_count >= 5 then
    raise exception 'Państwo ma już 5 aktywnych bonusów Elfa';
  end if;

  return new;
end;
$$;

drop trigger if exists winter_fest_elf_country_limit on public.winter_fest_effects;
create trigger winter_fest_elf_country_limit
before insert on public.winter_fest_effects
for each row execute function public.winter_fest_enforce_elf_country_limit();

update public.winter_fest_events
set ends_at = timestamptz '2026-12-30 23:00:00+00',
    timezone = 'Europe/Warsaw',
    updated_at = now()
where id = 'winter_fest_2026';
