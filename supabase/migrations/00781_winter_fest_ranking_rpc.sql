create or replace function public.winter_fest_get_ranking(p_limit integer default 20)
returns table(user_id uuid, display_name text, username text, snowflakes bigint, candy_canes bigint, total_score bigint)
language sql stable security definer set search_path=public,auth
as $$
 select w.user_id,p.display_name,p.username,w.snowflakes,w.candy_canes,(w.snowflakes+w.candy_canes) as total_score
 from public.winter_fest_wallets w join public.profiles p on p.id=w.user_id
 where auth.uid() is not null
 order by (w.snowflakes+w.candy_canes) desc,w.snowflakes desc,w.updated_at asc
 limit greatest(1,least(coalesce(p_limit,20),100));
$$;
revoke all on function public.winter_fest_get_ranking(integer) from public,anon;
grant execute on function public.winter_fest_get_ranking(integer) to authenticated;