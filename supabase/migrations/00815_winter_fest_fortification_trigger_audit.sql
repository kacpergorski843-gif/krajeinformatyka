create or replace function public.winter_fest_mark_daily_fortification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_country_id uuid;
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
  v_inserted integer := 0;
begin
  if new.building::text not in ('fort_1', 'fort_2', 'fort_3')
     or new.built_by is null
     or new.built_at is null
     or (new.built_at at time zone 'Europe/Warsaw')::date <> v_day
     or not exists (
       select 1 from public.winter_fest_missions
       where id = 'daily_fortification' and active and mission_type = 'daily'
     )
  then
    return new;
  end if;

  select r.country_id into v_country_id
  from public.regions r
  where r.id = new.region_id;

  if v_country_id is not null and exists (
    select 1 from public.profiles p
    where p.id = new.built_by and p.country_id = v_country_id
  ) then
    insert into public.winter_fest_mission_completions(user_id, mission_id, completion_key)
    values (new.built_by, 'daily_fortification', 'daily_fortification:' || v_day::text)
    on conflict (user_id, mission_id, completion_key) do nothing;

    get diagnostics v_inserted = row_count;

    if v_inserted > 0 then
      insert into public.winter_fest_audit_log(
        event_id, actor_id, target_user_id, action, entity_type, entity_id, details
      ) values (
        'winter_fest_2026', new.built_by, new.built_by,
        'daily_fortification_completed', 'mission', 'daily_fortification',
        jsonb_build_object(
          'day', v_day,
          'country_id', v_country_id,
          'region_id', new.region_id,
          'slot_index', new.slot_index,
          'building', new.building::text
        )
      );
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.winter_fest_mark_daily_fortification() from public, anon, authenticated;
