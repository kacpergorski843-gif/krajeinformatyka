create or replace function public.winter_fest_get_rankings(p_limit integer default 50)
returns table(ranking_type text, user_id uuid, display_name text, username text, snowflakes bigint, candy_canes bigint, score bigint)
language sql stable security definer set search_path=public,auth
as $$
  with wallets as (
    select w.user_id, p.display_name, p.username, w.snowflakes, w.candy_canes
    from public.winter_fest_wallets w
    join public.profiles p on p.id=w.user_id
    where auth.uid() is not null
  ),
  snow as (
    select 'snowflakes'::text ranking_type, user_id, display_name, username, snowflakes, candy_canes, snowflakes score
    from wallets order by snowflakes desc, user_id limit greatest(1,least(coalesce(p_limit,50),100))
  ),
  candy as (
    select 'candy_canes'::text ranking_type, user_id, display_name, username, snowflakes, candy_canes, candy_canes score
    from wallets order by candy_canes desc, user_id limit greatest(1,least(coalesce(p_limit,50),100))
  ),
  total as (
    select 'total'::text ranking_type, user_id, display_name, username, snowflakes, candy_canes, snowflakes+candy_canes score
    from wallets order by snowflakes+candy_canes desc, user_id limit greatest(1,least(coalesce(p_limit,50),100))
  )
  select * from snow union all select * from candy union all select * from total
$$;
revoke all on function public.winter_fest_get_rankings(integer) from public, anon;
grant execute on function public.winter_fest_get_rankings(integer) to authenticated;
