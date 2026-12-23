-- Winter Fest: repair automatic daily mission completion and fortification audit trail.
-- The reward is still claimed through winter_fest_claim_mission, which records wallet
-- transactions and the final reward audit atomically.

create or replace function public.winter_fest_complete_fresh_air_mission()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
  v_inserted integer := 0;
begin
  if v_user is null then
    raise exception 'Wymagane logowanie';
  end if;

  if not exists (
    select 1 from public.winter_fest_missions
    where id = 'daily_fresh_air' and active and mission_type = 'daily'
  ) then
    return jsonb_build_object('status', 'inactive');
  end if;

  insert into public.winter_fest_mission_completions(user_id, mission_id, completion_key)
  values (v_user, 'daily_fresh_air', 'daily_fresh_air:' || v_day::text)
  on conflict (user_id, mission_id, completion_key) do nothing;

  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    insert into public.winter_fest_audit_log(
      event_id, actor_id, target_user_id, action, entity_type, entity_id, details
    ) values (
      'winter_fest_2026', v_user, v_user, 'daily_fresh_air_completed',
      'mission', 'daily_fresh_air',
      jsonb_build_object('day', v_day, 'source', 'winter_fest_page_visit')
    );
  end if;

  return jsonb_build_object('status', case when v_inserted > 0 then 'completed' else 'already_completed' end);
end;
$$;

revoke all on function public.winter_fest_complete_fresh_air_mission() from public, anon;
grant execute on function public.winter_fest_complete_fresh_air_mission() to authenticated;

create or replace function public.winter_fest_mark_daily_transfer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
begin
  if new.kind = 'TRANSFER'
     and new.actor_id is not null
     and new.details->>'direction' = 'out'
     and new.details->>'resource' in ('balance', 'coal', 'oil', 'copper', 'iron', 'uranium')
     and exists (
       select 1 from public.profiles p
       where p.id = new.actor_id and p.country_id = new.country_id
     )
     and exists (
       select 1 from public.winter_fest_missions
       where id = 'daily_transfer' and active and mission_type = 'daily'
     )
  then
    insert into public.winter_fest_mission_completions(user_id, mission_id, completion_key)
    values (new.actor_id, 'daily_transfer', 'daily_transfer:' || v_day::text)
    on conflict (user_id, mission_id, completion_key) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.winter_fest_mark_daily_transfer() from public, anon, authenticated;
drop trigger if exists winter_fest_daily_transfer_completed on public.transactions;
create trigger winter_fest_daily_transfer_completed
after insert on public.transactions
for each row execute function public.winter_fest_mark_daily_transfer();

create or replace function public.winter_fest_mark_daily_fortification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_country_id uuid;
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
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
  end if;

  return new;
end;
$$;

revoke all on function public.winter_fest_mark_daily_fortification() from public, anon, authenticated;
drop trigger if exists winter_fest_daily_fortification_completed on public.region_slots;
create trigger winter_fest_daily_fortification_completed
after insert or update of building, built_by, built_at on public.region_slots
for each row execute function public.winter_fest_mark_daily_fortification();

create or replace function public.winter_fest_complete_fortification_mission()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
  v_country_id uuid;
  v_inserted integer := 0;
begin
  if v_user is null then
    raise exception 'Zaloguj się';
  end if;

  select country_id into v_country_id
  from public.profiles
  where id = v_user;

  if v_country_id is null or not exists (
    select 1
    from public.region_slots rs
    join public.regions r on r.id = rs.region_id
    where r.country_id = v_country_id
      and rs.built_by = v_user
      and rs.building::text in ('fort_1', 'fort_2', 'fort_3')
      and rs.built_at is not null
      and (rs.built_at at time zone 'Europe/Warsaw')::date = v_day
  ) then
    raise exception 'Nie znaleziono dzisiejszej fortyfikacji zbudowanej przez Ciebie';
  end if;

  if not exists (
    select 1 from public.winter_fest_missions
    where id = 'daily_fortification' and active and mission_type = 'daily'
  ) then
    raise exception 'Misja fortyfikacji jest nieaktywna';
  end if;

  insert into public.winter_fest_mission_completions(user_id, mission_id, completion_key)
  values (v_user, 'daily_fortification', 'daily_fortification:' || v_day::text)
  on conflict (user_id, mission_id, completion_key) do nothing;

  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    insert into public.winter_fest_audit_log(
      event_id, actor_id, target_user_id, action, entity_type, entity_id, details
    ) values (
      'winter_fest_2026', v_user, v_user, 'daily_fortification_completed',
      'mission', 'daily_fortification',
      jsonb_build_object('day', v_day, 'country_id', v_country_id)
    );
  end if;

  return jsonb_build_object(
    'status', case when v_inserted > 0 then 'completed' else 'already_completed' end,
    'reward_claimed', false,
    'message', 'Misja zaliczona. Odbierz nagrodę w sekcji misji dziennej.'
  );
end;
$$;

revoke all on function public.winter_fest_complete_fortification_mission() from public, anon;
grant execute on function public.winter_fest_complete_fortification_mission() to authenticated;

notify pgrst, 'reload schema';
