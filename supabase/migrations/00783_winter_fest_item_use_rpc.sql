create or replace function public.winter_fest_use_item(p_inventory_id uuid,p_target jsonb default '{}'::jsonb,p_idempotency_key text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_inv public.winter_fest_inventory%rowtype; v_effect text; v_hours integer; v_effect_id uuid;
begin
 if v_user is null then raise exception 'Wymagane logowanie'; end if;
 if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'Nieprawidłłowy klucz operacji'; end if;
 if exists(select 1 from public.winter_fest_item_uses where user_id=v_user and event_id='winter_fest_2026' and idempotency_key=p_idempotency_key) then return jsonb_build_object('status','already_used'); end if;
 select * into v_inv from public.winter_fest_inventory where id=p_inventory_id and user_id=v_user and event_id='winter_fest_2026' and quantity>0 for update;
 if not found then raise exception 'Nie znaleziono przedmiotu w ekwipunku'; end if;
 case v_inv.item_id
  when 'sleigh' then v_effect:='earnings_bonus'; v_hours:=72;
  when 'elf' then v_effect:='extra_war_vote'; v_hours:=720;
  when 'fort' then v_effect:='snow_fort_protection'; v_hours:=48;
  when 'rocket' then if jsonb_typeof(p_target->'building_ids')<>'array' or jsonb_array_length(p_target->'building_ids') not between 1 and 3 then raise exception 'Wybierz od 1 do 3 budynków'; end if; v_effect:='rocket_reindeer_pending'; v_hours:=10;
  when 'gift' then raise exception 'Losowanie worka prezentów wymaga skonfigurowanej puli nagród';
  else raise exception 'Tego przedmiotu nie można obecnie użyć';
 end case;
 insert into public.winter_fest_item_uses(event_id,user_id,inventory_id,item_id,target,idempotency_key) values('winter_fest_2026',v_user,p_inventory_id,v_inv.item_id,coalesce(p_target,'{}'::jsonb),p_idempotency_key);
 update public.winter_fest_inventory set quantity=quantity-1 where id=p_inventory_id;
 insert into public.winter_fest_effects(event_id,user_id,effect_type,source_item_id,ends_at,metadata) values('winter_fest_2026',v_user,v_effect,v_inv.item_id,now()+make_interval(hours=>v_hours),jsonb_build_object('target',coalesce(p_target,'{}'::jsonb))) returning id into v_effect_id;
 insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details) values('winter_fest_2026',v_user,v_user,'item_used','inventory',p_inventory_id::text,jsonb_build_object('item_id',v_inv.item_id,'effect_id',v_effect_id));
 return jsonb_build_object('status','used','item_id',v_inv.item_id,'effect_id',v_effect_id,'effect',v_effect,'ends_at',now()+make_interval(hours=>v_hours));
end $$;
revoke all on function public.winter_fest_use_item(uuid,jsonb,text) from public,anon;
grant execute on function public.winter_fest_use_item(uuid,jsonb,text) to authenticated;