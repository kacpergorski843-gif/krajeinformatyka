-- Route Winter Fest reindeer rockets directly into the country's standard Arsenal (missile I).
-- Existing owned rockets are transferred once; inventory rows remain at quantity zero for history/FKs.

update public.countries c
set missile_1 = coalesce(c.missile_1, 0) + owned.quantity
from (
  select p.country_id, sum(i.quantity)::numeric as quantity
  from public.winter_fest_inventory i
  join public.profiles p on p.id = i.user_id
  where i.event_id = 'winter_fest_2026' and i.item_id = 'rocket' and i.quantity > 0 and p.country_id is not null
  group by p.country_id
) owned
where c.id = owned.country_id;

update public.winter_fest_inventory i set quantity = 0
from public.profiles p
where p.id = i.user_id and p.country_id is not null
  and i.event_id = 'winter_fest_2026' and i.item_id = 'rocket' and i.quantity > 0;

create or replace function public.winter_fest_purchase(p_item_id text, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path to 'public', 'auth'
as $function$
declare
  u uuid:=auth.uid(); item public.winter_fest_shop_items%rowtype; w public.winter_fest_wallets%rowtype;
  qty integer; bal1 bigint; bal2 bigint; v_country uuid; v_missile_stock numeric; event_key text:='winter_fest_2026';
begin
  if u is null then raise exception 'Wymagane logowanie'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'Nieprawidłowy klucz operacji'; end if;
  if exists(select 1 from public.winter_fest_transactions where user_id=u and event_id=event_key and idempotency_key=p_idempotency_key) then return jsonb_build_object('status','already_processed'); end if;
  select * into item from public.winter_fest_shop_items where id=p_item_id and event_id=event_key and active for update;
  if not found then raise exception 'Przedmiot jest niedostępny'; end if;
  if p_item_id='rocket' then
    select country_id into v_country from public.profiles where id=u;
    if v_country is null then raise exception 'Musisz mieć przypisane państwo, aby kupić rakietę'; end if;
  else
    select coalesce(sum(quantity),0)::integer into qty from public.winter_fest_inventory where user_id=u and item_id=p_item_id and event_id=event_key;
    if item.stock_limit is not null and qty>=item.stock_limit then raise exception 'Osiągnięto limit przedmiotu'; end if;
  end if;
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
  update public.winter_fest_wallets set
    snowflakes=snowflakes-(case when item.currency='snowflakes' then item.price else 0 end)-(case when item.secondary_currency='snowflakes' then item.secondary_price else 0 end),
    candy_canes=candy_canes-(case when item.currency='candy_canes' then item.price else 0 end)-(case when item.secondary_currency='candy_canes' then item.secondary_price else 0 end),
    updated_at=now() where user_id=u returning * into w;
  if p_item_id='rocket' then
    update public.countries set missile_1=coalesce(missile_1,0)+1 where id=v_country returning missile_1 into v_missile_stock;
    if not found then raise exception 'Nie znaleziono państwa w Arsenale'; end if;
  else
    insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity) values(event_key,u,p_item_id,1)
    on conflict(event_id,user_id,item_id) do update set quantity=public.winter_fest_inventory.quantity+1;
  end if;
  insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key)
  values(event_key,u,item.currency,-item.price,case when item.currency='snowflakes' then w.snowflakes else w.candy_canes end,'purchase','shop_item',p_item_id,p_idempotency_key);
  if item.secondary_price>0 then
    insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key)
    values(event_key,u,item.secondary_currency,-item.secondary_price,case when item.secondary_currency='snowflakes' then w.snowflakes else w.candy_canes end,'purchase','shop_item',p_item_id,p_idempotency_key||':secondary');
  end if;
  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values(event_key,u,u,'purchase','shop_item',p_item_id,jsonb_build_object('price',item.price,'currency',item.currency,'secondary_price',item.secondary_price,'secondary_currency',item.secondary_currency,'arsenal_missile_1',case when p_item_id='rocket' then v_missile_stock else null end));
  return jsonb_build_object('status','purchased','item_id',p_item_id,'destination',case when p_item_id='rocket' then 'arsenal' else 'inventory' end,'missile_1',v_missile_stock,'snowflakes',w.snowflakes,'candy_canes',w.candy_canes);
end
$function$;

-- Legacy rocket rows cannot be consumed through the old inventory-use RPC.
do $$
declare v_def text; v_new_def text;
begin
 select pg_get_functiondef('public.winter_fest_use_item(uuid,jsonb,text)'::regprocedure) into v_def;
 v_new_def := regexp_replace(
   v_def,
   '  if v_inv.item_id = ''rocket'' then.*?  end if;' || chr(10) || chr(10) || '  case v_inv.item_id',
   '  if v_inv.item_id = ''rocket'' then raise exception ''Rakiety Winter Fest są obsługiwane wyłącznie w Arsenale''; end if;' || chr(10) || chr(10) || '  case v_inv.item_id',
   's'
 );
 if v_new_def = v_def or position('Rakiety Winter Fest są obsługiwane wyłącznie w Arsenale' in v_new_def) = 0 then
   raise exception 'Nie udało się zablokować używania rakiet z ekwipunku';
 end if;
 execute v_new_def;
end;
$$;

update public.winter_fest_shop_items set description='Po zakupie trafia bezpośrednio do Arsenału jako rakieta I. Limit zakupu: 2 dziennie.',updated_at=now()
where event_id='winter_fest_2026' and id='rocket';

notify pgrst, 'reload schema';
