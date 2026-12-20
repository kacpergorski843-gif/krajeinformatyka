create table if not exists public.winter_fest_loot_rewards (
  id text primary key,
  event_id text not null references public.winter_fest_events(id) on delete cascade,
  name text not null,
  reward_type text not null check (reward_type in ('currency','item','building','regional_title')),
  weight integer not null check (weight > 0),
  payload jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(event_id,id)
);
alter table public.winter_fest_loot_rewards enable row level security;
drop policy if exists "Authenticated users can read active Winter Fest loot rewards" on public.winter_fest_loot_rewards;
create policy "Authenticated users can read active Winter Fest loot rewards"
on public.winter_fest_loot_rewards for select to authenticated using (active = true);
revoke all on public.winter_fest_loot_rewards from anon, authenticated;
grant select on public.winter_fest_loot_rewards to authenticated;

insert into public.winter_fest_loot_rewards(id,event_id,name,reward_type,weight,payload,active) values
('kr_1t','winter_fest_2026','1 BLN KR','currency',29,jsonb_build_object('currency','KR','amount',1000000000000),true),
('kr_2t','winter_fest_2026','2 BLN KR','currency',20,jsonb_build_object('currency','KR','amount',2000000000000),true),
('kr_5t','winter_fest_2026','5 BLN KR','currency',10,jsonb_build_object('currency','KR','amount',5000000000000),true),
('kr_10t','winter_fest_2026','10 BLN KR','currency',5,jsonb_build_object('currency','KR','amount',10000000000000),true),
('opl_5','winter_fest_2026','5 OPL','currency',10,jsonb_build_object('currency','OPL','amount',5),true),
('opl_10','winter_fest_2026','10 OPL','currency',5,jsonb_build_object('currency','OPL','amount',10),true),
('rocket_1','winter_fest_2026','Rakieta poziomu I','item',8,jsonb_build_object('inventory_item_id','rocket_1'),true),
('rocket_2','winter_fest_2026','Rakieta poziomu II','item',5,jsonb_build_object('inventory_item_id','rocket_2'),true),
('rocket_3','winter_fest_2026','Rakieta poziomu III','item',3,jsonb_build_object('inventory_item_id','rocket_3'),true),
('gift_factory','winter_fest_2026','Fabryka prezentów','building',2,jsonb_build_object('inventory_item_id','gift_factory','production_currency','KR','production_per_day',500000000000,'permanent',true,'requires_empty_region_slot',true),true),
('coal_factory','winter_fest_2026','Świąteczna wytwórnia węgla','building',2,jsonb_build_object('inventory_item_id','coal_factory','production_currency','coal','production_per_day',200,'permanent',true,'requires_empty_region_slot',true),true),
('winter_ruler','winter_fest_2026','Władca Zimy','regional_title',1,jsonb_build_object('bonus_type','all_income_percent','bonus_percent',10,'requires_region_assignment',true,'transfers_with_region',true,'permanent',true),true)
on conflict (id) do update set name=excluded.name,reward_type=excluded.reward_type,weight=excluded.weight,payload=excluded.payload,active=excluded.active,updated_at=now();

update public.winter_fest_shop_items
set metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('reward_pool','winter_fest_2026','price',1500,'currency','candy_canes'),
    price=1500,currency='candy_canes',updated_at=now()
where event_id='winter_fest_2026' and id='gift';
