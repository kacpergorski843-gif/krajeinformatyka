alter table public.winter_fest_events drop constraint if exists winter_fest_events_status_check;
alter table public.winter_fest_events add constraint winter_fest_events_status_check
  check (status = any (array['draft'::text,'scheduled'::text,'active'::text,'paused'::text,'maintenance'::text,'ended'::text]));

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
  if exists(select 1 from public.winter_fest_events where id='winter_fest_2026' and status in ('maintenance','paused')) then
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