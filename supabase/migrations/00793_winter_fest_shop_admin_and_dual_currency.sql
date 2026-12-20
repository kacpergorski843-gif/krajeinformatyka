alter table public.winter_fest_shop_items add column if not exists secondary_price bigint not null default 0 check(secondary_price>=0);
alter table public.winter_fest_shop_items add column if not exists secondary_currency text;
create or replace function public.winter_fest_purchase(p_item_id text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='public','auth' as $$
declare u uuid:=auth.uid(); item public.winter_fest_shop_items%rowtype; w public.winter_fest_wallets%rowtype; qty integer; bal1 bigint; bal2 bigint; event_key text:='winter_fest_2026';
begin
 if u is null then raise exception 'Wymagane logowanie'; end if;
 if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'Nieprawidłowy klucz operacji'; end if;
 if exists(select 1 from public.winter_fest_transactions where user_id=u and event_id=event_key and idempotency_key=p_idempotency_key) then return jsonb_build_object('status','already_processed'); end if;
 select * into item from public.winter_fest_shop_items where id=p_item_id and event_id=event_key and active for update;
 if not found then raise exception 'Przedmiot jest niedostępny'; end if;
 select coalesce(sum(quantity),0)::integer into qty from public.winter_fest_inventory where user_id=u and item_id=p_item_id and event_id=event_key;
 if item.stock_limit is not null and qty>=item.stock_limit then raise exception 'Osiągnięto limit przedmiotu'; end if;
 if item.daily_limit is not null and (select count(*) from public.winter_fest_transactions where user_id=u and event_id=event_key and transaction_type='purchase' and reference_id=p_item_id and created_at>=date_trunc('day',now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw')>=item.daily_limit then raise exception 'Osiągnięto dzienny limit zakupu'; end if;
 insert into public.winter_fest_wallets(user_id,snowflakes,candy_canes) values(u,0,0) on conflict(user_id) do nothing;
 select * into w from public.winter_fest_wallets where user_id=u for update;
 bal1:=case when item.currency='snowflakes' then w.snowflakes else w.candy_canes end;
 if bal1<item.price then raise exception 'Za mało środków'; end if;
 if item.secondary_price>0 then
  if item.secondary_currency not in ('snowflakes','candy_canes') or item.secondary_currency=item.currency then raise exception 'Nieprawidłowa druga waluta'; end if;
  bal2:=case when item.secondary_currency='snowflakes' then w.snowflakes else w.candy_canes end;
  if bal2<item.secondary_price then raise exception 'Za mało środków w drugiej walucie'; end if;
 end if;
 update public.winter_fest_wallets set snowflakes=snowflakes-(case when item.currency='snowflakes' then item.price else 0 end)-(case when item.secondary_currency='snowflakes' then item.secondary_price else 0 end),candy_canes=candy_canes-(case when item.currency='candy_canes' then item.price else 0 end)-(case when item.secondary_currency='candy_canes' then item.secondary_price else 0 end),updated_at=now() where user_id=u returning * into w;
 insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity) values(event_key,u,p_item_id,1) on conflict(event_id,user_id,item_id) do update set quantity=public.winter_fest_inventory.quantity+1;
 insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key) values(event_key,u,item.currency,-item.price,case when item.currency='snowflakes' then w.snowflakes else w.candy_canes end,'purchase','shop_item',p_item_id,p_idempotency_key);
 if item.secondary_price>0 then insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key) values(event_key,u,item.secondary_currency,-item.secondary_price,case when item.secondary_currency='snowflakes' then w.snowflakes else w.candy_canes end,'purchase','shop_item',p_item_id,p_idempotency_key||':secondary'); end if;
 insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details) values(event_key,u,u,'purchase','shop_item',p_item_id,jsonb_build_object('price',item.price,'currency',item.currency,'secondary_price',item.secondary_price,'secondary_currency',item.secondary_currency));
 return jsonb_build_object('status','purchased','item_id',p_item_id,'snowflakes',w.snowflakes,'candy_canes',w.candy_canes);
end $$;
create or replace function public.winter_fest_admin_save_shop_item(p_id text,p_name text,p_description text,p_price bigint,p_currency text,p_secondary_price bigint,p_secondary_currency text,p_item_type text,p_active boolean,p_metadata jsonb)
returns text language plpgsql security definer set search_path='public','auth' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not exists(select 1 from public.user_roles where user_id=u and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień'; end if;
 if p_id is null or p_id !~ '^[a-z0-9_-]{2,64}$' or length(trim(p_name)) not between 2 and 100 or p_price<0 or p_secondary_price<0 or p_currency not in ('snowflakes','candy_canes') or (p_secondary_price>0 and (p_secondary_currency not in ('snowflakes','candy_canes') or p_secondary_currency=p_currency)) then raise exception 'Nieprawidłowe dane przedmiotu'; end if;
 insert into public.winter_fest_shop_items(event_id,id,name,description,price,currency,secondary_price,secondary_currency,item_type,active,metadata) values('winter_fest_2026',p_id,trim(p_name),coalesce(p_description,''),p_price,p_currency,p_secondary_price,nullif(p_secondary_currency,''),coalesce(p_item_type,'item'),coalesce(p_active,true),coalesce(p_metadata,'{}'::jsonb))
 on conflict(event_id,id) do update set name=excluded.name,description=excluded.description,price=excluded.price,currency=excluded.currency,secondary_price=excluded.secondary_price,secondary_currency=excluded.secondary_currency,item_type=excluded.item_type,active=excluded.active,metadata=excluded.metadata,updated_at=now();
 return p_id;
end $$;
create or replace function public.winter_fest_admin_save_loot_reward(p_id text,p_name text,p_reward_type text,p_weight integer,p_payload jsonb,p_active boolean)
returns text language plpgsql security definer set search_path='public','auth' as $$
declare u uuid:=auth.uid(); total_other integer;
begin
 if u is null or not exists(select 1 from public.user_roles where user_id=u and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień'; end if;
 if p_id is null or p_id !~ '^[a-z0-9_-]{2,64}$' or length(trim(p_name)) not between 2 and 120 or p_reward_type not in ('currency','item','building','regional_title') or p_weight<0 or p_weight>100 then raise exception 'Nieprawidłowe dane nagrody'; end if;
 select coalesce(sum(weight),0) into total_other from public.winter_fest_loot_rewards where event_id='winter_fest_2026' and id<>p_id and active;
 if coalesce(p_active,true) and total_other+p_weight>100 then raise exception 'Aktywne szanse w worku nie mogą przekroczyć 100%%'; end if;
 insert into public.winter_fest_loot_rewards(event_id,id,name,reward_type,weight,payload,active) values('winter_fest_2026',p_id,trim(p_name),p_reward_type,p_weight,coalesce(p_payload,'{}'::jsonb),coalesce(p_active,true))
 on conflict(event_id,id) do update set name=excluded.name,reward_type=excluded.reward_type,weight=excluded.weight,payload=excluded.payload,active=excluded.active,updated_at=now();
 return p_id;
end $$;
revoke all on function public.winter_fest_purchase(text,text) from public,anon;
revoke all on function public.winter_fest_admin_save_shop_item(text,text,text,bigint,text,bigint,text,text,boolean,jsonb) from public,anon;
revoke all on function public.winter_fest_admin_save_loot_reward(text,text,text,integer,jsonb,boolean) from public,anon;
grant execute on function public.winter_fest_purchase(text,text) to authenticated;
grant execute on function public.winter_fest_admin_save_shop_item(text,text,text,bigint,text,bigint,text,text,boolean,jsonb) to authenticated;
grant execute on function public.winter_fest_admin_save_loot_reward(text,text,text,integer,jsonb,boolean) to authenticated;