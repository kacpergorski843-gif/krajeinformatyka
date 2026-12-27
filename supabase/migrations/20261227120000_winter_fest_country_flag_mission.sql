-- Winter Fest: automatically complete the permanent country-flag mission.
insert into public.winter_fest_missions (
  id, title, description, mission_type, verification,
  snowflakes_reward, candy_reward, active, available_on
)
values (
  'permanent_set_flag',
  'Ustaw flagę kraju',
  'Ustaw flagę swojego państwa w aplikacji. Jeśli flaga jest już ustawiona, misja zaliczy się automatycznie.',
  'permanent',
  'automatic',
  100,
  20,
  true,
  null
)
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  mission_type = excluded.mission_type,
  verification = excluded.verification,
  snowflakes_reward = excluded.snowflakes_reward,
  candy_reward = excluded.candy_reward,
  active = excluded.active,
  available_on = excluded.available_on;

create or replace function public.winter_fest_complete_flag_mission_for_country(p_country_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_country_id is null
     or not exists (
       select 1
       from public.countries c
       where c.id = p_country_id
         and nullif(trim(c.flag), '') is not null
     )
     or not exists (
       select 1
       from public.winter_fest_missions m
       where m.id = 'permanent_set_flag'
         and m.active
         and m.mission_type = 'permanent'
         and m.verification = 'automatic'
     )
  then
    return;
  end if;

  with inserted as (
    insert into public.winter_fest_mission_completions(user_id, mission_id, completion_key)
    select p.id, 'permanent_set_flag', 'permanent_set_flag'
    from public.profiles p
    where p.country_id = p_country_id
    on conflict (user_id, mission_id, completion_key) do nothing
    returning user_id
  )
  insert into public.winter_fest_audit_log(
    event_id, actor_id, target_user_id, action, entity_type, entity_id, details
  )
  select
    'winter_fest_2026',
    null,
    inserted.user_id,
    'permanent_flag_mission_completed',
    'mission',
    'permanent_set_flag',
    jsonb_build_object('country_id', p_country_id, 'source', 'country_flag_set')
  from inserted;
end;
$function$;

create or replace function public.winter_fest_sync_flag_mission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_country_id uuid;
begin
  if tg_table_name = 'countries' then
    if tg_op = 'UPDATE' and new.flag is not distinct from old.flag then
      return new;
    end if;
    v_country_id := new.id;
  elsif tg_table_name = 'profiles' then
    if tg_op = 'UPDATE' and new.country_id is not distinct from old.country_id then
      return new;
    end if;
    v_country_id := new.country_id;
  else
    return new;
  end if;

  perform public.winter_fest_complete_flag_mission_for_country(v_country_id);
  return new;
end;
$function$;

revoke all on function public.winter_fest_complete_flag_mission_for_country(uuid) from public, anon, authenticated;
revoke all on function public.winter_fest_sync_flag_mission() from public, anon, authenticated;

drop trigger if exists winter_fest_country_flag_mission on public.countries;
create trigger winter_fest_country_flag_mission
after insert or update of flag on public.countries
for each row execute function public.winter_fest_sync_flag_mission();

drop trigger if exists winter_fest_profile_flag_mission on public.profiles;
create trigger winter_fest_profile_flag_mission
after insert or update of country_id on public.profiles
for each row execute function public.winter_fest_sync_flag_mission();

-- Backfill: all existing players whose country already has a flag.
select public.winter_fest_complete_flag_mission_for_country(c.id)
from public.countries c
where nullif(trim(c.flag), '') is not null;

notify pgrst, 'reload schema';