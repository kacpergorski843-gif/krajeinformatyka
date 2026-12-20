-- Dedicated Winter Fest reindeer rocket: independent Arsenal stock and a three-building strike.
create table if not exists public.winter_fest_country_rockets (
  country_id uuid primary key references public.countries(id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now()
);
alter table public.winter_fest_country_rockets enable row level security;
drop policy if exists winter_fest_country_rockets_read on public.winter_fest_country_rockets;
create policy winter_fest_country_rockets_read on public.winter_fest_country_rockets
for select to authenticated using (true);
grant select on public.winter_fest_country_rockets to authenticated;
revoke insert, update, delete on public.winter_fest_country_rockets from anon, authenticated;

-- Purchases of the Winter Fest rocket are never regular missile I.
do $$
declare v_def text; v_new text;
begin
 select pg_get_functiondef('public.winter_fest_purchase(text,text)'::regprocedure) into v_def;
 v_new := replace(v_def,
   'update public.countries set missile_1=coalesce(missile_1,0)+1 where id=v_country returning missile_1 into v_missile_stock;',
   'insert into public.winter_fest_country_rockets(country_id,quantity) values(v_country,1) on conflict(country_id) do update set quantity=public.winter_fest_country_rockets.quantity+1,updated_at=now() returning quantity into v_missile_stock;');
 if v_new = v_def then
   if position('winter_fest_country_rockets' in v_def)=0 then raise exception 'Purchase function rocket destination not found'; end if;
 end if;
 execute v_new;
end;
$$;

create or replace function public.launch_reindeer_rocket(
  p_country_id uuid,
  p_region_id uuid,
  p_slot_ids uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_region public.regions%rowtype;
  v_def public.countries%rowtype;
  v_slots jsonb := '[]'::jsonb;
  v_slot record;
  v_count integer;
  v_remaining integer;
  v_now timestamptz := now();
begin
  perform public.assert_can_manage(p_country_id);
  if coalesce(array_length(p_slot_ids,1),0) <> 3 then
    raise exception 'Rakieta Renifera wymaga dokładnie 3 budynków z jednego regionu';
  end if;
  if (select count(distinct x) from unnest(p_slot_ids) x) <> 3 then
    raise exception 'Wybierz 3 różne budynki';
  end if;

  select * into v_region from public.regions where id=p_region_id for update;
  if v_region.id is null then raise exception 'Nie znaleziono regionu'; end if;
  if v_region.country_id=p_country_id then raise exception 'Nie możesz atakować własnego regionu'; end if;
  select * into v_def from public.countries where id=v_region.country_id for update;
  if coalesce(v_def.indestructible_buildings,false) then raise exception 'Budynki tego państwa są chronione przed zniszczeniem'; end if;

  select count(*) into v_count from public.region_slots
  where region_id=p_region_id and id=any(p_slot_ids);
  if v_count <> 3 then raise exception 'Wszystkie 3 budynki muszą znajdować się w wybranym regionie'; end if;
  if exists (
    select 1 from public.winter_fest_rocket_locks l
    join public.region_slots s on s.region_id=l.region_id and s.slot_index=l.slot_index
    where l.region_id=p_region_id and l.slot_index in (
      select slot_index from public.region_slots where id=any(p_slot_ids)
    ) and l.locked_until>v_now
  ) then raise exception 'Co najmniej jeden wybrany slot jest zablokowany po wcześniejszym ataku'; end if;

  update public.winter_fest_country_rockets set quantity=quantity-1,updated_at=v_now
  where country_id=p_country_id and quantity>0 returning quantity into v_remaining;
  if not found then raise exception 'Brak Rakiety Renifera w arsenale'; end if;

  for v_slot in
    select id,slot_index,building::text as building
    from public.region_slots where region_id=p_region_id and id=any(p_slot_ids)
    order by slot_index for update
  loop
    insert into public.winter_fest_rocket_locks(region_id,slot_index,locked_until,attacker_country_id,destroyed_building)
    values(p_region_id,v_slot.slot_index,v_now+interval '24 hours',p_country_id,v_slot.building)
    on conflict(region_id,slot_index) do update
      set locked_until=greatest(public.winter_fest_rocket_locks.locked_until,excluded.locked_until),
          attacker_country_id=excluded.attacker_country_id,destroyed_building=excluded.destroyed_building;
    v_slots:=v_slots||jsonb_build_array(jsonb_build_object(
      'slot_id',v_slot.id,'slot_index',v_slot.slot_index,'building',v_slot.building,
      'rebuild_locked_until',v_now+interval '24 hours'));
  end loop;

  delete from public.region_slots where region_id=p_region_id and id=any(p_slot_ids);

  insert into public.missile_strikes(attacker_country_id,defender_country_id,region_id,region_name,
    missile_code,result,aa_defense,destroyed,actor_id,region_aa,required_aa)
  values(p_country_id,v_region.country_id,p_region_id,v_region.name,'reindeer_rocket',
    'CEL ZNISZCZONY',v_region.aa_defense,v_slots,auth.uid(),v_region.aa_defense,0);

  insert into public.transactions(country_id,kind,label,amount_kr,actor_id,details)
  values
    (p_country_id,'WINTER_FEST_STRIKE','Atak Rakietą Renifera — Winter Fest',0,auth.uid(),
      jsonb_build_object('defender_country_id',v_region.country_id,'region_id',p_region_id,'destroyed',v_slots,'rebuild_lock_hours',24)),
    (v_region.country_id,'DEFENSE','Atak Rakietą Renifera na region '||v_region.name,0,auth.uid(),
      jsonb_build_object('attacker_country_id',p_country_id,'destroyed',v_slots,'rebuild_lock_hours',24));

  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',auth.uid(),auth.uid(),'reindeer_rocket_strike','region',p_region_id::text,
    jsonb_build_object('defender_country_id',v_region.country_id,'destroyed',v_slots,'rebuild_lock_hours',24));

  return jsonb_build_object('ok',true,'launched',1,'intercepted',0,'impacts',1,
    'destroyed',3,'destroyed_slots',v_slots,'rebuild_lock_hours',24,'remaining',v_remaining);
end;
$$;
revoke all on function public.launch_reindeer_rocket(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.launch_reindeer_rocket(uuid,uuid,uuid[]) to authenticated;
notify pgrst,'reload schema';

update public.winter_fest_shop_items
set description='Osobna Rakieta Renifera. Po zakupie trafia do Arsenału, niszczy dokładnie 3 budynki w jednym wrogim regionie i blokuje odbudowę tych slotów na 24 godziny. Limit zakupu: 2 dziennie.', updated_at=now()
where event_id='winter_fest_2026' and id='rocket';
