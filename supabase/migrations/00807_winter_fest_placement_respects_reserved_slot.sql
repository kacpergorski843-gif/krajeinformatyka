-- Winter Fest reward buildings may use only regional slots 1-8.
-- Slot 9 is reserved for fortifications by the core game.
do $$
declare
  d text;
  marker text := 'insert into public.winter_fest_placements(event_id,user_id,country_id,region_id,item_id,production_per_day,production_currency)';
begin
  select pg_get_functiondef('public.winter_fest_place_reward(uuid,uuid)'::regprocedure) into d;
  if position('Slots 1-8 w regionie są już zajęte' in d) > 0 then
    return;
  end if;
  if position(marker in d) = 0 then
    raise exception 'Unexpected winter_fest_place_reward definition';
  end if;
  d := replace(
    d,
    marker,
    'if (select count(*) from public.region_slots where region_id=p_region_id and slot_index between 1 and 8) + (select count(*) from public.winter_fest_placements where region_id=p_region_id) >= 8 then raise exception ''Slots 1-8 w regionie są już zajęte. Slot 9 jest przeznaczony wyłącznie dla fortyfikacji.''; end if; ' || marker
  );
  execute d;
end $$;
