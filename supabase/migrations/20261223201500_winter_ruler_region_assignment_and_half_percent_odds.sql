-- Convert Władca Zimy into an assignable regional title and set its exact 0.5% drop chance.
create table if not exists public.winter_fest_region_titles (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id) on delete cascade,
  title_id text not null,
  title_name text not null,
  bonus_percent numeric not null default 10,
  granted_by uuid not null references public.profiles(id),
  granted_at timestamptz not null default now(),
  economy_bonus_id uuid references public.economy_bonuses(id) on delete set null,
  unique (region_id, title_id)
);
alter table public.winter_fest_region_titles enable row level security;
drop policy if exists winter_fest_region_titles_read on public.winter_fest_region_titles;
create policy winter_fest_region_titles_read on public.winter_fest_region_titles for select to authenticated using (true);
grant select on public.winter_fest_region_titles to authenticated;
create index if not exists winter_fest_region_titles_region_idx on public.winter_fest_region_titles(region_id);

insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity,metadata)
select 'winter_fest_2026',t.granted_by,'winter_ruler',1,
       jsonb_build_object('reward_id','winter_ruler','reward_name','Władca Zimy','reward_type','regional_title','restored_from_country_title',true)
from public.winter_fest_country_titles t
where t.title_id='winter_ruler' and t.granted_by is not null
on conflict(event_id,user_id,item_id) do update
set quantity=public.winter_fest_inventory.quantity+excluded.quantity,metadata=excluded.metadata;

delete from public.economy_bonuses eb
using public.winter_fest_country_titles t
where t.title_id='winter_ruler' and eb.country_id=t.country_id
  and eb.created_by=t.granted_by and eb.percent=10 and eb.ends_at=t.expires_at;
delete from public.winter_fest_country_titles where title_id='winter_ruler';

create or replace function public.winter_fest_sync_region_title_owner()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.country_id is distinct from old.country_id then
    update public.economy_bonuses eb set country_id=new.country_id
    from public.winter_fest_region_titles rt
    where rt.region_id=new.id and rt.economy_bonus_id=eb.id;
  end if;
  return new;
end;
$$;
drop trigger if exists winter_fest_region_title_owner_sync on public.regions;
create trigger winter_fest_region_title_owner_sync after update of country_id on public.regions
for each row execute function public.winter_fest_sync_region_title_owner();

create or replace function public.winter_fest_assign_winter_ruler(p_inventory_id uuid,p_region_id uuid)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
  v_user uuid:=auth.uid();
  v_country uuid;
  v_region_country uuid;
  v_inventory public.winter_fest_inventory%rowtype;
  v_title_id uuid;
  v_bonus_id uuid;
begin
  if v_user is null then raise exception 'Wymagane logowanie'; end if;
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if exists(select 1 from public.winter_fest_events where id='winter_fest_2026' and status='maintenance') then
    raise exception 'Winter Fest jest w trybie konserwacji. Przypisywanie tytułów jest zablokowane.';
  end if;
  select country_id into v_country from public.profiles where id=v_user;
  if v_country is null then raise exception 'Najpierw przypisz państwo do konta'; end if;
  select country_id into v_region_country from public.regions where id=p_region_id for update;
  if not found or v_region_country is distinct from v_country then
    raise exception 'Możesz przypisać Władcę Zimy tylko do regionu swojego państwa';
  end if;
  select * into v_inventory from public.winter_fest_inventory
   where id=p_inventory_id and user_id=v_user and event_id='winter_fest_2026'
     and item_id='winter_ruler' and quantity>0 for update;
  if not found then raise exception 'Nie masz Władcy Zimy w ekwipunku'; end if;
  if exists(select 1 from public.winter_fest_region_titles rt join public.regions r on r.id=rt.region_id
            where rt.title_id='winter_ruler' and r.country_id=v_country) then
    raise exception 'Twoje państwo ma już przypisanego Władcę Zimy';
  end if;
  insert into public.winter_fest_region_titles(region_id,title_id,title_name,bonus_percent,granted_by)
  values(p_region_id,'winter_ruler','Władca Zimy',10,v_user) returning id into v_title_id;
  insert into public.economy_bonuses(percent,starts_at,ends_at,created_by,country_id)
  values(10,now(),timestamptz '9999-12-31 00:00:00+00',v_user,v_country) returning id into v_bonus_id;
  update public.winter_fest_region_titles set economy_bonus_id=v_bonus_id where id=v_title_id;
  update public.winter_fest_inventory set quantity=quantity-1 where id=p_inventory_id;
  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_user,v_user,'winter_ruler_assigned','region',p_region_id::text,
         jsonb_build_object('title','Władca Zimy','bonus_percent',10,'economy_bonus_id',v_bonus_id));
  return jsonb_build_object('status','assigned','region_id',p_region_id,'title','Władca Zimy','bonus_percent',10);
end;
$$;
revoke all on function public.winter_fest_assign_winter_ruler(uuid,uuid) from public;
grant execute on function public.winter_fest_assign_winter_ruler(uuid,uuid) to authenticated;

update public.winter_fest_loot_rewards set weight=weight*2
where event_id='winter_fest_2026' and id<>'winter_ruler';
update public.winter_fest_loot_rewards set weight=weight+1
where event_id='winter_fest_2026' and id='kr_1t';
update public.winter_fest_loot_rewards set weight=1
where event_id='winter_fest_2026' and id='winter_ruler';

create or replace function public.winter_fest_open_gift_bag(p_inventory_id uuid,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path to 'public','auth' as $function$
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
  v_rocket_item text;
begin
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if v_user is null then raise exception 'Wymagane logowanie'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'Nieprawidłowy klucz operacji'; end if;
  if exists(select 1 from public.winter_fest_gift_openings where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key) then
    return (select jsonb_build_object('status','already_opened','opening_id',id,'rewards',rewards)
      from public.winter_fest_gift_openings where event_id='winter_fest_2026' and user_id=v_user and idempotency_key=p_idempotency_key);
  end if;
  select * into v_inv from public.winter_fest_inventory where id=p_inventory_id and user_id=v_user
    and event_id='winter_fest_2026' and item_id='gift' and quantity>0 for update;
  if not found then raise exception 'Nie masz worka prezentów w ekwipunku'; end if;
  select country_id into v_country from public.profiles where id=v_user;
  if v_country is not null then perform 1 from public.countries where id=v_country for update; end if;
  update public.winter_fest_inventory set quantity=quantity-1 where id=p_inventory_id;
  for v_slot in 1..3 loop
    select coalesce(sum(weight),0)::integer into v_total from public.winter_fest_loot_rewards r
    where r.event_id='winter_fest_2026' and r.active
      and not (r.id='winter_ruler' and v_country is not null and exists(
        select 1 from public.winter_fest_region_titles rt join public.regions rg on rg.id=rt.region_id
        where rt.title_id='winter_ruler' and rg.country_id=v_country));
    if v_total<=0 then raise exception 'Brak dostępnych nagród w puli'; end if;
    v_roll:=random()*v_total;
    select * into v_reward from (
      select r.*,sum(r.weight) over(order by r.id) as cumulative_weight
      from public.winter_fest_loot_rewards r
      where r.event_id='winter_fest_2026' and r.active
        and not (r.id='winter_ruler' and v_country is not null and exists(
          select 1 from public.winter_fest_region_titles rt join public.regions rg on rg.id=rt.region_id
          where rt.title_id='winter_ruler' and rg.country_id=v_country))
    ) weighted where cumulative_weight>v_roll order by cumulative_weight limit 1;
    v_rocket_item:=v_reward.payload->>'inventory_item_id';
    if v_reward.reward_type='currency' and v_reward.payload->>'currency'='KR' and v_country is not null then
      update public.countries set balance=balance+(v_reward.payload->>'amount')::numeric where id=v_country;
    elsif v_reward.reward_type='item' and v_rocket_item in ('rocket_1','rocket_2','rocket_3') and v_country is not null then
      update public.countries set
        missile_1=coalesce(missile_1,0)+case when v_rocket_item='rocket_1' then 1 else 0 end,
        missile_2=coalesce(missile_2,0)+case when v_rocket_item='rocket_2' then 1 else 0 end,
        missile_3=coalesce(missile_3,0)+case when v_rocket_item='rocket_3' then 1 else 0 end
      where id=v_country;
    else
      insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity,metadata)
      values('winter_fest_2026',v_user,case when v_reward.reward_type='currency' then 'gift_reward_'||v_reward.id else coalesce(v_rocket_item,v_reward.id) end,1,
        jsonb_build_object('reward_id',v_reward.id,'reward_name',v_reward.name,'reward_type',v_reward.reward_type,'payload',v_reward.payload,'gift_opening_slot',v_slot))
      on conflict(event_id,user_id,item_id) do update
        set quantity=public.winter_fest_inventory.quantity+1,metadata=excluded.metadata;
    end if;
    v_rewards:=v_rewards||jsonb_build_array(jsonb_build_object('slot',v_slot,'id',v_reward.id,'name',v_reward.name,'reward_type',v_reward.reward_type,'weight',v_reward.weight,'payload',v_reward.payload));
  end loop;
  insert into public.winter_fest_gift_openings(event_id,user_id,inventory_id,idempotency_key,rewards)
  values('winter_fest_2026',v_user,p_inventory_id,p_idempotency_key,v_rewards) returning id into v_open_id;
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
