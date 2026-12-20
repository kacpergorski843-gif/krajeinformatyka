create table if not exists public.winter_fest_gift_openings (
  id uuid primary key default gen_random_uuid(),
  event_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  inventory_id uuid not null references public.winter_fest_inventory(id),
  idempotency_key text not null,
  rewards jsonb not null,
  created_at timestamptz not null default now(),
  unique(event_id,user_id,idempotency_key)
);
alter table public.winter_fest_gift_openings enable row level security;
drop policy if exists "Users read own gift openings" on public.winter_fest_gift_openings;
create policy "Users read own gift openings" on public.winter_fest_gift_openings for select to authenticated using (user_id=(select auth.uid()));
revoke all on public.winter_fest_gift_openings from anon, authenticated;
grant select on public.winter_fest_gift_openings to authenticated;
create or replace function public.winter_fest_open_gift_bag(p_inventory_id uuid,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
 v_user uuid:=auth.uid(); v_inv public.winter_fest_inventory%rowtype;
 v_wallet public.winter_fest_wallets%rowtype; v_rewards jsonb:='[]'::jsonb;
 v_reward record; v_roll numeric; v_total integer; v_country uuid; v_open_id uuid;
 v_slot integer; v_balance bigint;
begin
 if v_user is null then raise exception 'Wymagane logowanie'; end if;
 if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'Nieprawidłowy klucz operacji'; end if;
 select * into v_inv from public.winter_fest_inventory where id=p_inventory_id and user_id=v_user and event_id='winter_fest_2026' and item_id='gift' and quantity>0 for update;
 if not found then raise exception 'Nie masz worka prezentów w ekwipunku'; end if;
 if exists(select 1 from public.winter_fest_gift_openings where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key) then
   return (select jsonb_build_object('status','already_opened','opening_id',id,'rewards',rewards) from public.winter_fest_gift_openings where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key);
 end if;
 select coalesce(sum(weight),0)::integer into v_total from public.winter_fest_loot_rewards where event_id='winter_fest_2026' and active;
 if v_total<>100 then raise exception 'Pula nagród musi sumować się do 100%%'; end if;
 insert into public.winter_fest_wallets(user_id,snowflakes,candy_canes) values(v_user,0,0) on conflict(user_id) do nothing;
 select * into v_wallet from public.winter_fest_wallets where user_id=v_user for update;
 if v_wallet.candy_canes<1500 then raise exception 'Potrzebujesz 1500 lasek cukrowych'; end if;
 update public.winter_fest_wallets set candy_canes=candy_canes-1500,updated_at=now() where user_id=v_user returning candy_canes into v_balance;
 update public.winter_fest_inventory set quantity=quantity-1 where id=p_inventory_id;
 select country_id into v_country from public.profiles where id=v_user;
 for v_slot in 1..3 loop
   v_roll:=random()*v_total;
   select * into v_reward from (select r.*,sum(r.weight) over(order by r.id) as cumulative_weight from public.winter_fest_loot_rewards r where r.event_id='winter_fest_2026' and r.active) weighted where cumulative_weight>v_roll order by cumulative_weight limit 1;
   if v_reward.reward_type='currency' and v_reward.payload->>'currency'='KR' and v_country is not null then
     update public.countries set balance=balance+(v_reward.payload->>'amount')::numeric where id=v_country;
   else
     insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity,metadata)
     values('winter_fest_2026',v_user,case when v_reward.reward_type='currency' then 'gift_reward_'||v_reward.id else coalesce(v_reward.payload->>'inventory_item_id',v_reward.id) end,1,jsonb_build_object('reward_id',v_reward.id,'reward_name',v_reward.name,'reward_type',v_reward.reward_type,'payload',v_reward.payload,'gift_opening_slot',v_slot))
     on conflict(event_id,user_id,item_id) do update set quantity=public.winter_fest_inventory.quantity+1,metadata=excluded.metadata;
   end if;
   v_rewards:=v_rewards||jsonb_build_array(jsonb_build_object('slot',v_slot,'id',v_reward.id,'name',v_reward.name,'reward_type',v_reward.reward_type,'weight',v_reward.weight,'payload',v_reward.payload));
 end loop;
 insert into public.winter_fest_gift_openings(event_id,user_id,inventory_id,idempotency_key,rewards) values('winter_fest_2026',v_user,p_inventory_id,p_idempotency_key,v_rewards) returning id into v_open_id;
 insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key,metadata) values('winter_fest_2026',v_user,'candy_canes',-1500,v_balance,'gift_open','gift_opening',v_open_id::text,p_idempotency_key,jsonb_build_object('rewards',v_rewards));
 insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details) values('winter_fest_2026',v_user,v_user,'gift_bag_opened','gift_opening',v_open_id::text,jsonb_build_object('rewards',v_rewards));
 return jsonb_build_object('status','opened','opening_id',v_open_id,'rewards',v_rewards);
end $$;
revoke all on function public.winter_fest_open_gift_bag(uuid,text) from public,anon;
grant execute on function public.winter_fest_open_gift_bag(uuid,text) to authenticated;