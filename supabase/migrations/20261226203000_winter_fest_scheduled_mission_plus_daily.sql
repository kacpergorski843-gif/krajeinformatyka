-- Keep the regular daily mission in addition to a date-specific mission.
create or replace function public.winter_fest_get_daily_mission()
returns setof public.winter_fest_missions language plpgsql security definer set search_path to ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_day date:=(now() at time zone 'Europe/Warsaw')::date;
  v_mission public.winter_fest_missions%rowtype;
begin
  if v_user is null then raise exception 'Zaloguj się'; end if;
  if not public.winter_fest_access_allowed() or v_day>date '2026-12-31' then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
  insert into public.winter_fest_mission_assignments(user_id,mission_id,assigned_on)
    select v_user,m.id,v_day from public.winter_fest_missions m where m.active and m.available_on=v_day
    on conflict(user_id,mission_id) do nothing;
  if not exists(
    select 1 from public.winter_fest_mission_assignments a
    join public.winter_fest_missions assigned on assigned.id=a.mission_id
    where a.user_id=v_user and a.assigned_on=v_day and assigned.available_on is null
  ) then
    select m.* into v_mission from public.winter_fest_missions m
    where m.active and m.mission_type='daily' and m.available_on is null
      and (m.id<>'daily_wishes' or v_day=date '2026-12-24')
      and not exists(select 1 from public.winter_fest_mission_assignments a where a.user_id=v_user and a.mission_id=m.id)
      and not exists(select 1 from public.winter_fest_mission_completions c where c.user_id=v_user and c.mission_id=m.id)
      and not exists(select 1 from public.winter_fest_claims c where c.user_id=v_user and c.claim_type in ('mission','mission_auto') and (c.claim_key=m.id or c.claim_key like m.id||':%'))
      and not exists(select 1 from public.winter_fest_mission_submissions s where s.user_id=v_user and s.mission_id=m.id)
    order by case when m.id='daily_wishes' then 0 else 1 end,md5(v_user::text||v_day::text||m.id) limit 1;
    if found then insert into public.winter_fest_mission_assignments(user_id,mission_id,assigned_on) values(v_user,v_mission.id,v_day) on conflict(user_id,mission_id) do nothing; end if;
  end if;
  return query select m.* from public.winter_fest_mission_assignments a join public.winter_fest_missions m on m.id=a.mission_id
    where a.user_id=v_user and a.assigned_on<=v_day and m.active and (m.available_on is null or m.available_on=v_day)
      and (m.id<>'daily_wishes' or v_day=date '2026-12-24')
      and not exists(select 1 from public.winter_fest_claims c where c.user_id=v_user and c.claim_type in ('mission','mission_auto') and (c.claim_key=m.id or c.claim_key like m.id||':%'))
    order by a.assigned_on,a.created_at;
end;$function$;
notify pgrst,'reload schema';