-- Winter Fest item actions and daily reindeer rocket purchase limit
update public.winter_fest_shop_items
set daily_limit = 2,
    description = 'Codziennie o 12:00 czasu polskiego wystrzel rakietę w Mikołaja i odbierz 2 worki prezentów. Limit zakupu: 2 dziennie.',
    updated_at = now()
where event_id = 'winter_fest_2026' and id = 'rocket';

CREATE OR REPLACE FUNCTION public.winter_fest_use_item(p_inventory_id uuid, p_target jsonb DEFAULT '{}'::jsonb, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_user uuid := auth.uid();
  v_inv public.winter_fest_inventory%rowtype;
  v_effect text;
  v_effect_id uuid;
  v_country uuid;
  v_today date := (now() at time zone 'Europe/Warsaw')::date;
  v_hour integer := extract(hour from (now() at time zone 'Europe/Warsaw'))::integer;
  v_result jsonb := '{}'::jsonb;
begin
  if v_user is null then raise exception 'Wymagane logowanie'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 or length(p_idempotency_key) > 128 then
    raise exception 'Nieprawidłowy klucz operacji';
  end if;

  if exists (
    select 1 from public.winter_fest_item_uses
    where user_id = v_user and event_id = 'winter_fest_2026' and idempotency_key = p_idempotency_key
  ) then
    return jsonb_build_object('status', 'already_used');
  end if;

  select * into v_inv
  from public.winter_fest_inventory
  where id = p_inventory_id and user_id = v_user
    and event_id = 'winter_fest_2026' and quantity > 0
  for update;

  if not found then raise exception 'Nie znaleziono przedmiotu w ekwipunku'; end if;

  if v_inv.item_id = 'rocket' then
    if v_hour <> 12 then raise exception 'Mikołaja można ostrzelać codziennie o 12:00 czasu polskiego'; end if;
    if exists (
      select 1 from public.winter_fest_item_uses
      where user_id = v_user and event_id = 'winter_fest_2026'
        and item_id = 'rocket'
        and (used_at at time zone 'Europe/Warsaw')::date = v_today
    ) then
      raise exception 'Dzisiejszy strzał w Mikołaja został już oddany';
    end if;

    insert into public.winter_fest_item_uses(event_id,user_id,inventory_id,item_id,target,result,idempotency_key)
    values('winter_fest_2026',v_user,p_inventory_id,'rocket',
      jsonb_build_object('action','shoot_santa','date',v_today),
      jsonb_build_object('gift_bags_awarded',2),p_idempotency_key);

    update public.winter_fest_inventory
    set quantity = quantity - 1
    where id = p_inventory_id;

    insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity)
    values('winter_fest_2026',v_user,'gift',2)
    on conflict(event_id,user_id,item_id)
    do update set quantity = public.winter_fest_inventory.quantity + 2;

    insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
    values('winter_fest_2026',v_user,v_user,'santa_shot','inventory',p_inventory_id::text,
      jsonb_build_object('gift_bags_awarded',2,'date',v_today));

    return jsonb_build_object('status','used','item_id','rocket','gift_bags_awarded',2);
  end if;

  select country_id into v_country from public.profiles where id = v_user;

  case v_inv.item_id
    when 'sleigh' then
      if v_country is null then raise exception 'Najpierw musisz posiadać państwo, aby aktywować sanie'; end if;
      v_effect := 'earnings_bonus';
      insert into public.economy_bonuses(percent,starts_at,ends_at,created_by,country_id)
      values(30,now(),now()+interval '72 hours',v_user,v_country);
    when 'elf' then
      v_effect := 'extra_war_vote';
    when 'fort' then
      v_effect := 'snow_fort_protection';
    else
      raise exception 'Tego przedmiotu nie można użyć w ten sposób';
  end case;

  insert into public.winter_fest_item_uses(event_id,user_id,inventory_id,item_id,target,result,idempotency_key)
  values('winter_fest_2026',v_user,p_inventory_id,v_inv.item_id,coalesce(p_target,'{}'::jsonb),
    jsonb_build_object('effect',v_effect),p_idempotency_key);

  update public.winter_fest_inventory set quantity = quantity - 1 where id = p_inventory_id;

  insert into public.winter_fest_effects(event_id,user_id,effect_type,source_item_id,ends_at,metadata)
  values('winter_fest_2026',v_user,v_effect,v_inv.item_id,
    now() + case when v_inv.item_id = 'sleigh' then interval '72 hours'
                 when v_inv.item_id = 'fort' then interval '48 hours'
                 else interval '30 days' end,
    jsonb_build_object('country_id',v_country))
  returning id into v_effect_id;

  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_user,v_user,'item_used','inventory',p_inventory_id::text,
    jsonb_build_object('item_id',v_inv.item_id,'effect_id',v_effect_id,'effect',v_effect));

  return jsonb_build_object('status','used','item_id',v_inv.item_id,'effect_id',v_effect_id,'effect',v_effect);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.winter_fest_open_gift_bag(p_inventory_id uuid, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_user uuid:=auth.uid();
  v_inv public.winter_fest_inventory%rowtype;
  v_rewards jsonb:='[]'::jsonb;
  v_reward record;
  v_roll numeric;
  v_total integer;
  v_country uuid;
  v_open_id uuid;
  v_slot integer;
begin
  if v_user is null then raise exception 'Wymagane logowanie'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then
    raise exception 'Nieprawidłowy klucz operacji';
  end if;

  if exists(select 1 from public.winter_fest_gift_openings
    where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key) then
    return (select jsonb_build_object('status','already_opened','opening_id',id,'rewards',rewards)
      from public.winter_fest_gift_openings
      where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key);
  end if;

  select * into v_inv from public.winter_fest_inventory
  where id=p_inventory_id and user_id=v_user and event_id='winter_fest_2026'
    and item_id='gift' and quantity>0
  for update;
  if not found then raise exception 'Nie masz worka prezentów w ekwipunku'; end if;

  select coalesce(sum(weight),0)::integer into v_total
  from public.winter_fest_loot_rewards where event_id='winter_fest_2026' and active;
  if v_total<>100 then raise exception 'Pula nagród musi sumować się do 100%%'; end if;

  update public.winter_fest_inventory set quantity=quantity-1 where id=p_inventory_id;
  select country_id into v_country from public.profiles where id=v_user;

  for v_slot in 1..3 loop
    v_roll:=random()*v_total;
    select * into v_reward from (
      select r.*,sum(r.weight) over(order by r.id) as cumulative_weight
      from public.winter_fest_loot_rewards r
      where r.event_id='winter_fest_2026' and r.active
    ) weighted
    where cumulative_weight>v_roll order by cumulative_weight limit 1;

    if v_reward.reward_type='currency' and v_reward.payload->>'currency'='KR' and v_country is not null then
      update public.countries set balance=balance+(v_reward.payload->>'amount')::numeric where id=v_country;
    else
      insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity,metadata)
      values('winter_fest_2026',v_user,
        case when v_reward.reward_type='currency' then 'gift_reward_'||v_reward.id
             else coalesce(v_reward.payload->>'inventory_item_id',v_reward.id) end,
        1,jsonb_build_object('reward_id',v_reward.id,'reward_name',v_reward.name,
          'reward_type',v_reward.reward_type,'payload',v_reward.payload,'gift_opening_slot',v_slot))
      on conflict(event_id,user_id,item_id)
      do update set quantity=public.winter_fest_inventory.quantity+1,metadata=excluded.metadata;
    end if;

    v_rewards:=v_rewards||jsonb_build_array(jsonb_build_object(
      'slot',v_slot,'id',v_reward.id,'name',v_reward.name,
      'reward_type',v_reward.reward_type,'weight',v_reward.weight,'payload',v_reward.payload));
  end loop;

  insert into public.winter_fest_gift_openings(event_id,user_id,inventory_id,idempotency_key,rewards)
  values('winter_fest_2026',v_user,p_inventory_id,p_idempotency_key,v_rewards)
  returning id into v_open_id;

  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_user,v_user,'gift_bag_opened','gift_opening',v_open_id::text,
    jsonb_build_object('rewards',v_rewards));

  return jsonb_build_object('status','opened','opening_id',v_open_id,'rewards',v_rewards);
end;
$function$
;

revoke all on function public.winter_fest_use_item(uuid,jsonb,text) from public,anon;
grant execute on function public.winter_fest_use_item(uuid,jsonb,text) to authenticated;
revoke all on function public.winter_fest_open_gift_bag(uuid,text) from public,anon;
grant execute on function public.winter_fest_open_gift_bag(uuid,text) to authenticated;
