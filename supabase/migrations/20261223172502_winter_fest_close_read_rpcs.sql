create or replace function public.winter_fest_get_ranking(p_limit integer default 20)
returns table(user_id uuid, display_name text, username text, snowflakes bigint, candy_canes bigint, total_score bigint)
language sql
stable
security definer
set search_path to 'public', 'auth'
as $function$
  select w.user_id, p.display_name, p.username, w.snowflakes, w.candy_canes,
         (w.snowflakes + w.candy_canes) as total_score
  from public.winter_fest_wallets w
  join public.profiles p on p.id = w.user_id
  where auth.uid() is not null
    and public.winter_fest_access_allowed()
  order by (w.snowflakes + w.candy_canes) desc, w.snowflakes desc, w.updated_at asc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$function$;

create or replace function public.winter_fest_get_rankings(p_limit integer default 50)
returns table(ranking_type text, user_id uuid, display_name text, username text, snowflakes bigint, candy_canes bigint, score bigint)
language sql
stable
security definer
set search_path to 'public', 'auth'
as $function$
  with wallets as (
    select
      w.user_id,
      p.display_name,
      p.username,
      w.snowflakes::bigint,
      w.candy_canes::bigint
    from public.winter_fest_wallets w
    join public.profiles p on p.id = w.user_id
    where auth.uid() is not null
      and public.winter_fest_access_allowed()
      and (
        not exists (
          select 1
          from public.user_roles ur
          where ur.user_id = w.user_id and ur.role = 'MAIN_ADMIN'
        )
        or w.user_id = auth.uid()
      )
  ),
  snow as (
    select 'snowflakes'::text ranking_type, user_id, display_name, username,
           snowflakes, candy_canes, snowflakes score
    from wallets
    order by snowflakes desc, user_id
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  ),
  candy as (
    select 'candy_canes'::text ranking_type, user_id, display_name, username,
           snowflakes, candy_canes, candy_canes score
    from wallets
    order by candy_canes desc, user_id
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  ),
  activity_counts as (
    select user_id, count(*)::bigint score
    from (
      select c.user_id
      from public.winter_fest_claims c
      where c.created_at >= (
        select starts_at from public.winter_fest_events where id = 'winter_fest_2026'
      )
      union all
      select v.user_id
      from public.winter_fest_activity_votes v
      join public.winter_fest_activity_sessions s
        on s.id = v.session_id and s.event_id = 'winter_fest_2026'
      union all
      select u.user_id
      from public.winter_fest_item_uses u
      where u.event_id = 'winter_fest_2026'
      union all
      select g.user_id
      from public.winter_fest_gift_openings g
      where g.event_id = 'winter_fest_2026'
    ) actions
    group by user_id
  ),
  active as (
    select 'activity'::text ranking_type, w.user_id, w.display_name, w.username,
           w.snowflakes, w.candy_canes, coalesce(a.score, 0)::bigint score
    from wallets w
    left join activity_counts a on a.user_id = w.user_id
    order by coalesce(a.score, 0) desc, w.user_id
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  )
  select * from snow
  union all
  select * from candy
  union all
  select * from active;
$function$;

create or replace function public.winter_fest_get_rocket_targets()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_user uuid := auth.uid();
  v_country uuid;
  v_targets jsonb;
begin
  if v_user is null then raise exception 'Wymagane logowanie'; end if;
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  select country_id into v_country from public.profiles where id = v_user;
  if v_country is null then raise exception 'Najpierw musisz posiadać państwo'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'region_id', q.region_id,
    'region_name', q.region_name,
    'country_id', q.country_id,
    'country_name', q.country_name,
    'slots', q.slots
  ) order by q.country_name, q.region_name), '[]'::jsonb)
  into v_targets
  from (
    select r.id as region_id, r.name as region_name, r.country_id,
      c.name as country_name,
      jsonb_agg(jsonb_build_object(
        'id', s.id, 'slot_index', s.slot_index, 'building', s.building::text
      ) order by s.slot_index) as slots
    from public.regions r
    join public.countries c on c.id = r.country_id
    join public.region_slots s on s.region_id = r.id
    where r.country_id <> v_country
      and not coalesce(c.indestructible_buildings, false)
      and not exists (
        select 1 from public.winter_fest_rocket_locks l
        where l.region_id = r.id and l.slot_index = s.slot_index and l.locked_until > now()
      )
    group by r.id, r.name, r.country_id, c.name
    having count(*) >= 3
  ) q;
  return v_targets;
end;
$function$;
