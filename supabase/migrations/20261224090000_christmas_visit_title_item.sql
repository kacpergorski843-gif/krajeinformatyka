create or replace function public.winter_fest_grant_christmas_visit_reward()
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_today date:=(now() at time zone 'Europe/Warsaw')::date; v_inserted integer:=0;
begin
 if v_user is null then raise exception 'Wymagane logowanie'; end if;
 if v_today<>date '2026-12-24' then return jsonb_build_object('status','outside_reward_day'); end if;
 if not public.winter_fest_access_allowed() then return jsonb_build_object('status','event_closed'); end if;
 insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity,metadata)
 values('winter_fest_2026',v_user,'winter_expert',1,jsonb_build_object('source','christmas_visit_2026','granted_on',v_today))
 on conflict(event_id,user_id,item_id) do nothing;
 get diagnostics v_inserted=row_count;
 if v_inserted=1 then
  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_user,v_user,'christmas_visit_reward_granted','inventory','winter_expert',jsonb_build_object('granted_on',v_today,'item_id','winter_expert'));
 end if;
 return jsonb_build_object('status',case when v_inserted=1 then 'granted' else 'already_granted' end,'item_id','winter_expert');
end;
$$;
revoke all on function public.winter_fest_grant_christmas_visit_reward() from public;
grant execute on function public.winter_fest_grant_christmas_visit_reward() to authenticated;
CREATE OR REPLACE FUNCTION public.winter_fest_use_item(p_inventory_id uuid, p_target jsonb DEFAULT '{}'::jsonb, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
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
  v_title_end timestamptz;
begin
  if not public.winter_fest_access_allowed() then
    raise exception 'Winter Fest został zakończony';
  end if;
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

  if v_inv.item_id = 'rocket' then raise exception 'Rakiety Winter Fest są obsługiwane wyłącznie w Arsenale'; end if;

  case v_inv.item_id
    when 'winter_expert' then
      if exists(select 1 from public.winter_fest_events where id='winter_fest_2026' and status in ('maintenance','paused')) then
        raise exception 'Winter Fest jest w trybie konserwacji. Używanie tytułu jest zablokowane.';
      end if;
      if v_country is null then raise exception 'Najpierw musisz posiadać państwo, aby aktywować tytuł'; end if;
      v_effect := 'holiday_expert_title';
      v_title_end := now() + interval '7 days';
      delete from public.economy_bonuses b using public.winter_fest_country_titles t
      where t.country_id=v_country and t.title_id='holiday_expert'
        and b.country_id=t.country_id and b.percent=t.bonus_percent and b.ends_at=t.expires_at;
      insert into public.winter_fest_country_titles(country_id,title_id,title_name,bonus_percent,expires_at,granted_by)
      values(v_country,'holiday_expert','Znawca Świąt',20,v_title_end,v_user)
      on conflict(country_id,title_id) do update set title_name=excluded.title_name,bonus_percent=excluded.bonus_percent,expires_at=excluded.expires_at,granted_by=excluded.granted_by,granted_at=now();
      insert into public.economy_bonuses(percent,starts_at,ends_at,created_by,country_id)
      values(20,now(),v_title_end,v_user,v_country);
    when 'sleigh' then
      if v_country is null then raise exception 'Najpierw musisz posiadać państwo, aby aktywować sanie'; end if;
      v_effect := 'earnings_bonus';
      insert into public.economy_bonuses(percent,starts_at,ends_at,created_by,country_id)
      values(30,now(),now()+interval '72 hours',v_user,v_country);
    when 'elf' then if v_country is null then raise exception 'Najpierw musisz posiadać państwo, aby aktywować Elfa'; end if; v_effect := 'extra_war_vote';
    when 'fort' then if v_country is null then raise exception 'Najpierw musisz posiadać państwo, aby aktywować fort śnieżny'; end if; v_effect := 'snow_fort_protection';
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
                 when v_inv.item_id = 'winter_expert' then interval '7 days'
                 else interval '30 days' end,
    jsonb_build_object('country_id',v_country))
  returning id into v_effect_id;
  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_user,v_user,'item_used','inventory',p_inventory_id::text,
    jsonb_build_object('item_id',v_inv.item_id,'effect_id',v_effect_id,'effect',v_effect));
  return jsonb_build_object('status','used','item_id',v_inv.item_id,'effect_id',v_effect_id,'effect',v_effect);
end;
$function$
