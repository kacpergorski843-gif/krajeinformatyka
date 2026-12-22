-- Władca Zimy is a permanent country title, not an inventory item.
insert into public.winter_fest_country_titles
  (country_id, title_id, title_name, bonus_percent, expires_at, granted_by)
select p.country_id, 'winter_ruler', 'Władca Zimy', 10,
       timestamptz '9999-12-31 00:00:00+00', min(i.user_id::text)::uuid
from public.winter_fest_inventory i
join public.profiles p on p.id = i.user_id
where i.event_id = 'winter_fest_2026' and i.item_id = 'winter_ruler'
  and p.country_id is not null and i.quantity > 0
group by p.country_id
on conflict (country_id, title_id) do nothing;

insert into public.economy_bonuses (percent, starts_at, ends_at, created_by, country_id)
select 10, now(), timestamptz '9999-12-31 00:00:00+00', min(i.user_id::text)::uuid, p.country_id
from public.winter_fest_inventory i
join public.profiles p on p.id = i.user_id
where i.event_id = 'winter_fest_2026' and i.item_id = 'winter_ruler'
  and p.country_id is not null and i.quantity > 0
group by p.country_id
having exists (
  select 1 from public.winter_fest_country_titles t
  where t.country_id = p.country_id and t.title_id = 'winter_ruler'
)
and not exists (
  select 1 from public.economy_bonuses eb
  where eb.country_id = p.country_id and eb.percent = 10
    and eb.ends_at = timestamptz '9999-12-31 00:00:00+00'
);

delete from public.winter_fest_inventory i
using public.profiles p
where p.id = i.user_id and p.country_id is not null
  and i.event_id = 'winter_fest_2026' and i.item_id = 'winter_ruler';

create or replace function public.winter_fest_open_gift_bag(p_inventory_id uuid, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_user uuid := auth.uid();
  v_inv public.winter_fest_inventory%rowtype;
  v_rewards jsonb := '[]'::jsonb;
  v_reward record;
  v_roll numeric;
  v_total integer;
  v_country uuid;
  v_open_id uuid;
  v_slot integer;
  v_rocket_item text;
  v_inserted integer;
begin
  if v_user is null then raise exception 'Wymagane logowanie'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'Nieprawidłowy klucz operacji'; end if;
  if exists(select 1 from public.winter_fest_gift_openings where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key) then
    return (select jsonb_build_object('status','already_opened','opening_id',id,'rewards',rewards) from public.winter_fest_gift_openings where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key);
  end if;
  select * into v_inv from public.winter_fest_inventory where id=p_inventory_id and user_id=v_user and event_id='winter_fest_2026' and item_id='gift' and quantity>0 for update;
  if not found then raise exception 'Nie masz worka prezentów w ekwipunku'; end if;

  select country_id into v_country from public.profiles where id=v_user;
  -- Serialize gift openings per country so two players cannot win the same country title concurrently.
  if v_country is not null then
    perform 1 from public.countries where id=v_country for update;
  end if;

  update public.winter_fest_inventory set quantity=quantity-1 where id=p_inventory_id;
  for v_slot in 1..3 loop
    select coalesce(sum(weight),0)::integer into v_total
    from public.winter_fest_loot_rewards r
    where r.event_id='winter_fest_2026' and r.active
      and not (r.id='winter_ruler' and (
        v_country is null or exists (
          select 1 from public.winter_fest_country_titles t
          where t.country_id=v_country and t.title_id='winter_ruler'
        )
      ));
    if v_total <= 0 then raise exception 'Brak dostępnych nagród w puli'; end if;

    v_roll:=random()*v_total;
    select * into v_reward
    from (
      select r.*,sum(r.weight) over(order by r.id) as cumulative_weight
      from public.winter_fest_loot_rewards r
      where r.event_id='winter_fest_2026' and r.active
        and not (r.id='winter_ruler' and (
          v_country is null or exists (
            select 1 from public.winter_fest_country_titles t
            where t.country_id=v_country and t.title_id='winter_ruler'
          )
        ))
    ) weighted
    where cumulative_weight>v_roll
    order by cumulative_weight
    limit 1;

    v_rocket_item := v_reward.payload->>'inventory_item_id';
    if v_reward.id='winter_ruler' and v_country is not null then
      insert into public.winter_fest_country_titles
        (country_id,title_id,title_name,bonus_percent,expires_at,granted_by)
      values
        (v_country,'winter_ruler','Władca Zimy',10,timestamptz '9999-12-31 00:00:00+00',v_user)
      on conflict (country_id,title_id) do nothing;
      get diagnostics v_inserted = row_count;
      if v_inserted > 0 then
        insert into public.economy_bonuses(percent,starts_at,ends_at,created_by,country_id)
        values(10,now(),timestamptz '9999-12-31 00:00:00+00',v_user,v_country);
      end if;
    elsif v_reward.reward_type='currency' and v_reward.payload->>'currency'='KR' and v_country is not null then
      update public.countries set balance=balance+(v_reward.payload->>'amount')::numeric where id=v_country;
    elsif v_reward.reward_type='item' and v_rocket_item in ('rocket_1','rocket_2','rocket_3') and v_country is not null then
      update public.countries
      set missile_1=coalesce(missile_1,0)+case when v_rocket_item='rocket_1' then 1 else 0 end,
          missile_2=coalesce(missile_2,0)+case when v_rocket_item='rocket_2' then 1 else 0 end,
          missile_3=coalesce(missile_3,0)+case when v_rocket_item='rocket_3' then 1 else 0 end
      where id=v_country;
    else
      insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity,metadata)
      values('winter_fest_2026',v_user,case when v_reward.reward_type='currency' then 'gift_reward_'||v_reward.id else coalesce(v_rocket_item,v_reward.id) end,1,
        jsonb_build_object('reward_id',v_reward.id,'reward_name',v_reward.name,'reward_type',v_reward.reward_type,'payload',v_reward.payload,'gift_opening_slot',v_slot))
      on conflict(event_id,user_id,item_id) do update set quantity=public.winter_fest_inventory.quantity+1,metadata=excluded.metadata;
    end if;
    v_rewards:=v_rewards||jsonb_build_array(jsonb_build_object('slot',v_slot,'id',v_reward.id,'name',v_reward.name,'reward_type',v_reward.reward_type,'weight',v_reward.weight,'payload',v_reward.payload));
  end loop;

  insert into public.winter_fest_gift_openings(event_id,user_id,inventory_id,idempotency_key,rewards)
  values('winter_fest_2026',v_user,p_inventory_id,p_idempotency_key,v_rewards)
  returning id into v_open_id;
  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_user,v_user,'gift_bag_opened','gift_opening',v_open_id::text,jsonb_build_object('rewards',v_rewards));
  if v_country is not null then
    insert into public.transactions(country_id,kind,label,amount_kr,actor_id,details)
    values(v_country,'WINTER_FEST_REWARD','Nagrody z worka prezentów',0,v_user,
      jsonb_build_object('source','winter_fest_gift_bag','opening_id',v_open_id,'rewards',v_rewards));
  end if;
  return jsonb_build_object('status','opened','opening_id',v_open_id,'rewards',v_rewards);
end;
$function$;
