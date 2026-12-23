-- Balance Winter Fest gift bags for the 7-day event.
-- A bag now costs 150 candy canes and still grants three reward rolls.
-- Ordinary KR/OPL payouts are reduced; premium title odds remain unchanged.

update public.winter_fest_shop_items
set price = 150,
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('price', 150)
where event_id = 'winter_fest_2026' and id = 'gift';

update public.winter_fest_loot_rewards
set
  weight = case id
    when 'coal_factory' then 1
    when 'gift_factory' then 1
    when 'kr_10t' then 2
    when 'kr_1t' then 48
    when 'kr_2t' then 20
    when 'kr_5t' then 5
    when 'opl_10' then 2
    when 'opl_5' then 8
    when 'rocket_1' then 8
    when 'rocket_2' then 3
    when 'rocket_3' then 1
    when 'winter_ruler' then 1
    else weight
  end,
  name = case id
    when 'kr_10t' then '1 BLN KR'
    when 'kr_1t' then '100 MLD KR'
    when 'kr_2t' then '200 MLD KR'
    when 'kr_5t' then '500 MLD KR'
    when 'opl_10' then '2 OPL'
    when 'opl_5' then '1 OPL'
    else name
  end,
  payload = case
    when id = 'kr_10t' then jsonb_set(payload, '{amount}', '1000000000000'::jsonb, true)
    when id = 'kr_1t' then jsonb_set(payload, '{amount}', '100000000000'::jsonb, true)
    when id = 'kr_2t' then jsonb_set(payload, '{amount}', '200000000000'::jsonb, true)
    when id = 'kr_5t' then jsonb_set(payload, '{amount}', '500000000000'::jsonb, true)
    when id = 'opl_10' then jsonb_set(payload, '{amount}', '2'::jsonb, true)
    when id = 'opl_5' then jsonb_set(payload, '{amount}', '1'::jsonb, true)
    else payload
  end
where event_id = 'winter_fest_2026'
  and id in ('coal_factory','gift_factory','kr_10t','kr_1t','kr_2t','kr_5t','opl_10','opl_5','rocket_1','rocket_2','rocket_3','winter_ruler');

do $$
declare
  v_count integer;
  v_total integer;
  v_ruler integer;
  v_price integer;
begin
  select count(*), coalesce(sum(weight) filter (where active),0)
    into v_count, v_total
  from public.winter_fest_loot_rewards
  where event_id='winter_fest_2026'
    and id in ('coal_factory','gift_factory','kr_10t','kr_1t','kr_2t','kr_5t','opl_10','opl_5','rocket_1','rocket_2','rocket_3','winter_ruler');

  select weight into v_ruler
  from public.winter_fest_loot_rewards
  where event_id='winter_fest_2026' and id='winter_ruler' and active;

  select price into v_price
  from public.winter_fest_shop_items
  where event_id='winter_fest_2026' and id='gift';

  if v_count <> 12 or v_total <> 100 or v_ruler <> 1 or v_price <> 150 then
    raise exception 'Gift bag balance validation failed: rows %, weight total %, ruler weight %, price %',
      v_count, v_total, v_ruler, v_price;
  end if;
end $$;
