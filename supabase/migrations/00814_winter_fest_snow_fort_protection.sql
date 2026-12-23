-- Winter Fest snow fort: protect the owning country from hostile building destruction
-- while the 48-hour effect is active. Owners and administrators retain normal control.

create or replace function public.winter_fest_guard_snow_fort()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_region_id uuid := old.region_id;
  v_country_id uuid;
  v_actor uuid := auth.uid();
begin
  select r.country_id into v_country_id
  from public.regions r
  where r.id = v_region_id;

  if v_country_id is null or not exists (
    select 1
    from public.winter_fest_effects e
    join public.profiles p on p.id = e.user_id
    where p.country_id = v_country_id
      and e.event_id = 'winter_fest_2026'
      and e.effect_type = 'snow_fort_protection'
      and e.starts_at <= now()
      and e.ends_at > now()
  ) then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if v_actor is not null and (
    exists (select 1 from public.profiles p where p.id = v_actor and p.country_id = v_country_id)
    or exists (select 1 from public.user_roles ur where ur.user_id = v_actor and ur.role in ('ADMIN','MAIN_ADMIN'))
  ) then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  raise exception 'Fort śnieżny chroni to państwo przed niszczeniem budynków do %',
    to_char(
      (select max(e.ends_at)
       from public.winter_fest_effects e
       join public.profiles p on p.id = e.user_id
       where p.country_id = v_country_id
         and e.event_id = 'winter_fest_2026'
         and e.effect_type = 'snow_fort_protection'
         and e.starts_at <= now()
         and e.ends_at > now()) at time zone 'Europe/Warsaw',
      'DD.MM.YYYY HH24:MI'
    );
end;
$$;

revoke all on function public.winter_fest_guard_snow_fort() from public, anon, authenticated;
drop trigger if exists winter_fest_snow_fort_protection on public.region_slots;
create trigger winter_fest_snow_fort_protection
before delete or update of building on public.region_slots
for each row execute function public.winter_fest_guard_snow_fort();
