alter table public.winter_fest_inventory drop constraint if exists winter_fest_inventory_item_id_fkey;

create or replace function public.winter_fest_open_gift_bag(p_inventory_id uuid, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path to 'public','auth' as $function$
declare
 v_user uuid:=auth.uid(); v_inv public.winter_fest_inventory%rowtype;
 v_rewards jsonb:='[]'::jsonb; v_reward record; v_roll numeric; v_total integer;
 v_country uuid; v_open_id uuid; v_slot integer;
begin
 if v_user is null then raise exception 'Wymagane logowanie'; end if;
 if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'Nieprawidłowy klucz operacji'; end if;
 if exists(select 1 from public.winter_fest_gift_openings where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key) then
  return (select jsonb_build_object('status','already_opened','opening_id',id,'rewards',rewards) from public.winter_fest_gift_openings where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key);
 end if;
 select * into v_inv from public.winter_fest_inventory where id=p_inventory_id and user_id=v_user and event_id='winter_fest_2026' and item_id='gift' and quantity>0 for update;
 if not found then raise exception 'Nie masz worka prezentów w ekwipunku'; end if;
 select coalesce(sum(weight),0)::integer into v_total from public.winter_fest_loot_rewards where event_id='winter_fest_2026' and active;
 if v_total<>100 then raise exception 'Pula nagród musi sumować się do 100%%'; end if;
 if v_inv.quantity=1 then delete from public.winter_fest_inventory where id=p_inventory_id;
 else update public.winter_fest_inventory set quantity=quantity-1 where id=p_inventory_id; end if;
 select country_id into v_country from public.profiles where id=v_user;
 for v_slot in 1..3 loop
  v_roll:=random()*v_total;
  select * into v_reward from (select r.*,sum(r.weight) over(order by r.id) cumulative_weight from public.winter_fest_loot_rewards r where r.event_id='winter_fest_2026' and r.active) weighted
  where cumulative_weight>v_roll order by cumulative_weight limit 1;
  if v_reward.reward_type='currency' and v_reward.payload->>'currency'='KR' and v_country is not null then
   update public.countries set balance=balance+(v_reward.payload->>'amount')::numeric where id=v_country;
  else
   insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity,metadata)
   values('winter_fest_2026',v_user,case when v_reward.reward_type='currency' then 'gift_reward_'||v_reward.id else coalesce(v_reward.payload->>'inventory_item_id',v_reward.id) end,1,
    jsonb_build_object('reward_id',v_reward.id,'reward_name',v_reward.name,'reward_type',v_reward.reward_type,'payload',v_reward.payload,'gift_opening_slot',v_slot))
   on conflict(event_id,user_id,item_id) do update set quantity=public.winter_fest_inventory.quantity+1,metadata=excluded.metadata;
  end if;
  v_rewards:=v_rewards||jsonb_build_array(jsonb_build_object('slot',v_slot,'id',v_reward.id,'name',v_reward.name,'reward_type',v_reward.reward_type,'weight',v_reward.weight,'payload',v_reward.payload));
 end loop;
 insert into public.winter_fest_gift_openings(event_id,user_id,inventory_id,idempotency_key,rewards) values('winter_fest_2026',v_user,p_inventory_id,p_idempotency_key,v_rewards) returning id into v_open_id;
 insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details) values('winter_fest_2026',v_user,v_user,'gift_bag_opened','gift_opening',v_open_id::text,jsonb_build_object('rewards',v_rewards));
 return jsonb_build_object('status','opened','opening_id',v_open_id,'rewards',v_rewards);
end $function$;
revoke all on function public.winter_fest_open_gift_bag(uuid,text) from public,anon;
grant execute on function public.winter_fest_open_gift_bag(uuid,text) to authenticated;

create or replace function public.winter_fest_get_rankings(p_limit integer default 50)
returns table(ranking_type text,user_id uuid,display_name text,username text,snowflakes bigint,candy_canes bigint,score bigint)
language sql stable security definer set search_path to 'public','auth' as $function$
 with wallets as (
  select w.user_id,p.display_name,p.username,w.snowflakes::bigint,w.candy_canes::bigint
  from public.winter_fest_wallets w join public.profiles p on p.id=w.user_id
  where auth.uid() is not null and not exists(select 1 from public.user_roles ur where ur.user_id=w.user_id and ur.role='MAIN_ADMIN')
 ), snow as (
  select 'snowflakes'::text ranking_type,user_id,display_name,username,snowflakes,candy_canes,snowflakes score from wallets order by snowflakes desc,user_id limit greatest(1,least(coalesce(p_limit,50),100))
 ), candy as (
  select 'candy_canes'::text ranking_type,user_id,display_name,username,snowflakes,candy_canes,candy_canes score from wallets order by candy_canes desc,user_id limit greatest(1,least(coalesce(p_limit,50),100))
 ), activity_counts as (
  select user_id,count(*)::bigint score from (
   select c.user_id from public.winter_fest_claims c where c.created_at >= (select starts_at from public.winter_fest_events where id='winter_fest_2026')
   union all select v.user_id from public.winter_fest_activity_votes v join public.winter_fest_activity_sessions s on s.id=v.session_id and s.event_id='winter_fest_2026'
   union all select u.user_id from public.winter_fest_item_uses u where u.event_id='winter_fest_2026'
   union all select g.user_id from public.winter_fest_gift_openings g where g.event_id='winter_fest_2026'
  ) actions group by user_id
 ), active as (
  select 'activity'::text ranking_type,w.user_id,w.display_name,w.username,w.snowflakes,w.candy_canes,coalesce(a.score,0)::bigint score from wallets w left join activity_counts a on a.user_id=w.user_id
  order by coalesce(a.score,0) desc,w.user_id limit greatest(1,least(coalesce(p_limit,50),100))
 )
 select * from snow union all select * from candy union all select * from active
$function$;
revoke all on function public.winter_fest_get_rankings(integer) from public,anon;
grant execute on function public.winter_fest_get_rankings(integer) to authenticated;