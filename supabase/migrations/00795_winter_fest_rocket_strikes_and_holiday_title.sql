-- Winter Fest 2026: reindeer rocket building strike, 24h rebuild lock and holiday title.
update public.winter_fest_shop_items
set daily_limit = 2,
    description = 'Rakieta ma dwa zastosowania: codziennie o 12:00 czasu polskiego strzał w Mikołaja daje 2 worki prezentów; dodatkowo można nią zniszczyć 3 budynki w jednym regionie przeciwnika. Odbudowa zniszczonych slotów jest zablokowana przez 24 godziny.',
    updated_at = now()
where event_id = 'winter_fest_2026' and id = 'rocket';

create table if not exists public.winter_fest_rocket_locks (
  region_id uuid not null references public.regions(id) on delete cascade,
  slot_index smallint not null check (slot_index between 1 and 9),
  locked_until timestamptz not null,
  attacker_country_id uuid references public.countries(id) on delete set null,
  destroyed_building text not null,
  created_at timestamptz not null default now(),
  primary key (region_id, slot_index)
);
alter table public.winter_fest_rocket_locks enable row level security;
drop policy if exists winter_fest_rocket_locks_read on public.winter_fest_rocket_locks;
create policy winter_fest_rocket_locks_read on public.winter_fest_rocket_locks
  for select to authenticated using (true);
grant select on public.winter_fest_rocket_locks to authenticated;
revoke insert, update, delete on public.winter_fest_rocket_locks from anon, authenticated;

create or replace function public.winter_fest_guard_rocket_rebuild()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_locked_until timestamptz;
begin
  select locked_until into v_locked_until
  from public.winter_fest_rocket_locks
  where region_id = new.region_id and slot_index = new.slot_index
    and locked_until > now();
  if v_locked_until is not null then
    raise exception 'Ten slot jest zablokowany po ataku rakietą do %',
      to_char(v_locked_until at time zone 'Europe/Warsaw','DD.MM.YYYY HH24:MI');
  end if;
  return new;
end;
$$;
revoke all on function public.winter_fest_guard_rocket_rebuild() from public, anon, authenticated;
drop trigger if exists winter_fest_rocket_rebuild_guard on public.region_slots;
create trigger winter_fest_rocket_rebuild_guard
before insert or update of region_id, slot_index on public.region_slots
for each row execute function public.winter_fest_guard_rocket_rebuild();

create or replace function public.winter_fest_get_rocket_targets()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_user uuid := auth.uid(); v_country uuid; v_targets jsonb;
begin
  if v_user is null then raise exception 'Wymagane logowanie'; end if;
  select country_id into v_country from public.profiles where id = v_user;
  if v_country is null then raise exception 'Najpierw musisz posiadać państwo'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'region_id', q.region_id,
    'region_name', q.region_name,
    'country_id', q.country_id,
    'country_name', q.country_name,
    'slots', q.slots
  ) order by q.country_name, q.region_name), '[]'::jsonb)
  into v_targets
  from (
    select r.id as region_id, r.name as region_name, r.country_id,
      c.name as country_name,
      jsonb_agg(jsonb_build_object(
        'id', s.id, 'slot_index', s.slot_index, 'building', s.building::text
      ) order by s.slot_index) as slots
    from public.regions r
    join public.countries c on c.id = r.country_id
    join public.region_slots s on s.region_id = r.id
    where r.country_id <> v_country
      and not coalesce(c.indestructible_buildings, false)
      and not exists (
        select 1 from public.winter_fest_rocket_locks l
        where l.region_id = r.id and l.slot_index = s.slot_index and l.locked_until > now()
      )
    group by r.id, r.name, r.country_id, c.name
    having count(*) >= 3
  ) q;
  return v_targets;
end;
$$;
revoke all on function public.winter_fest_get_rocket_targets() from public, anon;
grant execute on function public.winter_fest_get_rocket_targets() to authenticated;

create or replace function public.winter_fest_use_item(
  p_inventory_id uuid,
  p_target jsonb default '{}'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_inv public.winter_fest_inventory%rowtype;
  v_country uuid;
  v_today date := (now() at time zone 'Europe/Warsaw')::date;
  v_hour integer := extract(hour from (now() at time zone 'Europe/Warsaw'))::integer;
  v_action text;
  v_region public.regions%rowtype;
  v_target_ids uuid[];
  v_destroyed jsonb := '[]'::jsonb;
  v_slot record;
  v_effect text;
  v_effect_id uuid;
begin
  if v_user is null then raise exception 'Wymagane logowanie'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 or length(p_idempotency_key) > 128 then
    raise exception 'Nieprawidłowy klucz operacji';
  end if;
  if exists (
    select 1 from public.winter_fest_item_uses
    where user_id = v_user and event_id = 'winter_fest_2026' and idempotency_key = p_idempotency_key
  ) then return jsonb_build_object('status','already_used'); end if;

  select * into v_inv
  from public.winter_fest_inventory
  where id = p_inventory_id and user_id = v_user
    and event_id = 'winter_fest_2026' and quantity > 0
  for update;
  if not found then raise exception 'Nie znaleziono przedmiotu w ekwipunku'; end if;

  select country_id into v_country from public.profiles where id = v_user;

  if v_inv.item_id = 'rocket' then
    v_action := coalesce(p_target->>'action','shoot_santa');

    if v_action = 'shoot_santa' then
      if v_hour <> 12 then raise exception 'Mikołaja można ostrzelać codziennie o 12:00 czasu polskiego'; end if;
      if exists (
        select 1 from public.winter_fest_item_uses
        where user_id = v_user and event_id = 'winter_fest_2026' and item_id = 'rocket'
          and target->>'action' = 'shoot_santa'
          and (used_at at time zone 'Europe/Warsaw')::date = v_today
      ) then raise exception 'Dzisiejszy strzał w Mikołaja został już oddany'; end if;

      insert into public.winter_fest_item_uses(event_id,user_id,inventory_id,item_id,target,result,idempotency_key)
      values('winter_fest_2026',v_user,p_inventory_id,'rocket',
        jsonb_build_object('action','shoot_santa','date',v_today),
        jsonb_build_object('gift_bags_awarded',2),p_idempotency_key);
      update public.winter_fest_inventory set quantity = quantity - 1 where id = p_inventory_id;
      insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity)
      values('winter_fest_2026',v_user,'gift',2)
      on conflict(event_id,user_id,item_id)
      do update set quantity = public.winter_fest_inventory.quantity + 2;
      insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
      values('winter_fest_2026',v_user,v_user,'santa_shot','inventory',p_inventory_id::text,
        jsonb_build_object('gift_bags_awarded',2,'date',v_today));
      return jsonb_build_object('status','used','item_id','rocket','gift_bags_awarded',2);
    elsif v_action = 'strike_buildings' then
      if v_country is null then raise exception 'Najpierw musisz posiadać państwo'; end if;
      if jsonb_typeof(p_target->'building_ids') <> 'array'
        or jsonb_array_length(p_target->'building_ids') <> 3 then
        raise exception 'Wybierz dokładnie 3 budynki z jednego regionu';
      end if;
      select array_agg(distinct value::uuid) into v_target_ids
      from jsonb_array_elements_text(p_target->'building_ids') as x(value);
      if coalesce(array_length(v_target_ids,1),0) <> 3 then
        raise exception 'Wybierz 3 różne budynki';
      end if;

      select * into v_region
      from public.regions
      where id = (p_target->>'region_id')::uuid
      for update;
      if v_region.id is null then raise exception 'Nie znaleziono regionu'; end if;
      if v_region.country_id = v_country then raise exception 'Nie możesz atakować własnego regionu'; end if;
      if exists (
        select 1 from public.countries
        where id = v_region.country_id and coalesce(indestructible_buildings,false)
      ) then raise exception 'Budynki tego państwa są chronione przed zniszczeniem'; end if;

      if (select count(*) from public.region_slots
          where region_id = v_region.id and id = any(v_target_ids)) <> 3 then
        raise exception 'Wszystkie 3 budynki muszą znajdować się w wybranym regionie';
      end if;

      for v_slot in
        select id, slot_index, building::text as building
        from public.region_slots
        where region_id = v_region.id and id = any(v_target_ids)
        for update
      loop
        insert into public.winter_fest_rocket_locks(region_id,slot_index,locked_until,attacker_country_id,destroyed_building)
        values(v_region.id,v_slot.slot_index,now()+interval '24 hours',v_country,v_slot.building)
        on conflict(region_id,slot_index) do update
          set locked_until = greatest(public.winter_fest_rocket_locks.locked_until,excluded.locked_until),
              attacker_country_id = excluded.attacker_country_id,
              destroyed_building = excluded.destroyed_building;
        v_destroyed := v_destroyed || jsonb_build_array(jsonb_build_object(
          'slot_id',v_slot.id,'slot_index',v_slot.slot_index,'building',v_slot.building,
          'rebuild_locked_until',now()+interval '24 hours'));
      end loop;

      delete from public.region_slots where region_id = v_region.id and id = any(v_target_ids);

      insert into public.winter_fest_item_uses(event_id,user_id,inventory_id,item_id,target,result,idempotency_key)
      values('winter_fest_2026',v_user,p_inventory_id,'rocket',
        jsonb_build_object('action','strike_buildings','region_id',v_region.id,'building_ids',to_jsonb(v_target_ids)),
        jsonb_build_object('destroyed',v_destroyed,'rebuild_lock_hours',24),p_idempotency_key);
      update public.winter_fest_inventory set quantity = quantity - 1 where id = p_inventory_id;

      insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
      values('winter_fest_2026',v_user,v_user,'rocket_building_strike','region',v_region.id::text,
        jsonb_build_object('defender_country_id',v_region.country_id,'destroyed',v_destroyed,'rebuild_lock_hours',24));
      insert into public.transactions(country_id,kind,label,amount_kr,actor_id,details)
      values(v_region.country_id,'WINTER_FEST_STRIKE','Atak rakietą renifer — Winter Fest',0,v_user,
        jsonb_build_object('attacker_country_id',v_country,'region_id',v_region.id,'destroyed',v_destroyed,'rebuild_lock_hours',24));

      return jsonb_build_object('status','used','item_id','rocket','region_id',v_region.id,'destroyed',v_destroyed,'rebuild_lock_hours',24);
    else
      raise exception 'Nieznane zastosowanie rakiety';
    end if;
  end if;

  case v_inv.item_id
    when 'sleigh' then
      if v_country is null then raise exception 'Najpierw musisz posiadać państwo, aby aktywować sanie'; end if;
      v_effect := 'earnings_bonus';
      insert into public.economy_bonuses(percent,starts_at,ends_at,created_by,country_id)
      values(30,now(),now()+interval '72 hours',v_user,v_country);
    when 'elf' then v_effect := 'extra_war_vote';
    when 'fort' then v_effect := 'snow_fort_protection';
    else raise exception 'Tego przedmiotu nie można użyć w ten sposób';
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
$$;

create table if not exists public.winter_fest_country_titles (
  country_id uuid not null references public.countries(id) on delete cascade,
  title_id text not null,
  title_name text not null,
  bonus_percent numeric not null check (bonus_percent > 0),
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  granted_by uuid,
  primary key (country_id,title_id)
);
alter table public.winter_fest_country_titles enable row level security;
drop policy if exists winter_fest_country_titles_read on public.winter_fest_country_titles;
create policy winter_fest_country_titles_read on public.winter_fest_country_titles
  for select to authenticated using (true);
grant select on public.winter_fest_country_titles to authenticated;
revoke insert,update,delete on public.winter_fest_country_titles from anon,authenticated;

create or replace function public.winter_fest_admin_grant_holiday_title(p_country_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_admin uuid := auth.uid(); v_role text; v_title_end timestamptz := timestamptz '2027-01-01 00:00:00+01';
begin
  select role::text into v_role from public.user_roles
  where user_id = v_admin and role in ('ADMIN','MAIN_ADMIN')
  order by role desc limit 1;
  if v_admin is null or v_role is null then raise exception 'Brak uprawnień administratora'; end if;
  if not exists(select 1 from public.countries where id = p_country_id) then raise exception 'Nie znaleziono państwa'; end if;
  if now() >= v_title_end then raise exception 'Okres obowiązywania tytułu już się zakończył'; end if;

  insert into public.winter_fest_country_titles(country_id,title_id,title_name,bonus_percent,expires_at,granted_by)
  values(p_country_id,'holiday_expert','Znawca Świąt',20,v_title_end,v_admin)
  on conflict(country_id,title_id) do nothing;

  if not exists(select 1 from public.winter_fest_country_titles where country_id=p_country_id and title_id='holiday_expert' and granted_at > now()-interval '2 seconds') then
    if exists(select 1 from public.winter_fest_country_titles where country_id=p_country_id and title_id='holiday_expert' and granted_by=v_admin and granted_at <= now()-interval '2 seconds') then
      return jsonb_build_object('status','already_granted','title','Znawca Świąt');
    end if;
  end if;

  insert into public.economy_bonuses(percent,starts_at,ends_at,created_by,country_id)
  select 20,now(),v_title_end,v_admin,p_country_id
  where not exists(select 1 from public.economy_bonuses where country_id=p_country_id and created_by=v_admin and percent=20 and ends_at=v_title_end);

  insert into public.admin_actions(action,country_id,details,actor_id)
  values('WINTER_FEST_TITLE_GRANTED',p_country_id,jsonb_build_object('title','Znawca Świąt','bonus_percent',20,'ends_at',v_title_end),v_admin);
  return jsonb_build_object('status','granted','title','Znawca Świąt','bonus_percent',20,'ends_at',v_title_end);
end;
$$;
revoke all on function public.winter_fest_admin_grant_holiday_title(uuid) from public,anon;
grant execute on function public.winter_fest_admin_grant_holiday_title(uuid) to authenticated;

-- Daily economy is the only consumer of ordinary KR income bonuses. Sum the
-- active country-specific and global bonuses so the title remains effective
-- even when another ordinary-income bonus is active.
do $$
declare v_def text; v_old text; v_new text;
begin
  select pg_get_functiondef('public.run_daily_economy(date)'::regprocedure) into v_def;
  v_old := $old$
    v_bonus := coalesce((
      select eb.percent
      from public.economy_bonuses eb
      where eb.starts_at <= now()
        and eb.ends_at > now()
        and (eb.country_id = r.country_id or eb.country_id is null)
      order by
        case when eb.country_id = r.country_id then 0 else 1 end,
        eb.ends_at asc
      limit 1
    ), 0);
$old$;
  v_new := $new$
    v_bonus := coalesce((
      select sum(eb.percent)
      from public.economy_bonuses eb
      where eb.starts_at <= now()
        and eb.ends_at > now()
        and (eb.country_id = r.country_id or eb.country_id is null)
    ), 0);
$new$;
  if position(v_old in v_def) = 0 then
    raise exception 'Nie udało się zidentyfikować fragmentu bonusów w run_daily_economy';
  end if;
  execute replace(v_def,v_old,v_new);
end;
$$;

revoke all on function public.winter_fest_use_item(uuid,jsonb,text) from public,anon;
grant execute on function public.winter_fest_use_item(uuid,jsonb,text) to authenticated;
notify pgrst, 'reload schema';
