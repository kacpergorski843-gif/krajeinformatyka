create or replace function public.winter_fest_purchase(
  p_item_id text,
  p_idempotency_key text,
  p_payment_currency text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  u uuid := auth.uid();
  item public.winter_fest_shop_items%rowtype;
  w public.winter_fest_wallets%rowtype;
  qty integer;
  v_country uuid;
  v_country_balance numeric;
  v_missile_stock numeric;
  v_currency text;
  v_price bigint;
  event_key text := 'winter_fest_2026';
begin
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if u is null then raise exception 'Wymagane logowanie'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 or length(p_idempotency_key) > 128 then
    raise exception 'Nieprawidłowy klucz operacji';
  end if;
  if exists (
    select 1 from public.winter_fest_transactions
    where user_id = u and event_id = event_key and idempotency_key = p_idempotency_key
  ) then
    return jsonb_build_object('status', 'already_processed');
  end if;

  select * into item
  from public.winter_fest_shop_items
  where id = p_item_id and event_id = event_key and active
  for update;
  if not found then raise exception 'Przedmiot jest niedostępny'; end if;

  if p_item_id = 'rocket' then
    select country_id into v_country from public.profiles where id = u;
    if v_country is null then raise exception 'Musisz mieć przypisane państwo, aby kupić rakietę'; end if;
  else
    select coalesce(sum(quantity), 0)::integer into qty
    from public.winter_fest_inventory
    where user_id = u and item_id = p_item_id and event_id = event_key;
    if item.stock_limit is not null and qty >= item.stock_limit then raise exception 'Osiągnięto limit przedmiotu'; end if;
  end if;

  if item.daily_limit is not null and (
    select count(*) from public.winter_fest_transactions
    where user_id = u and event_id = event_key and transaction_type = 'purchase'
      and reference_id = p_item_id
      and created_at >= date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw'
  ) >= item.daily_limit then
    raise exception 'Osiągnięto dzienny limit zakupu';
  end if;

  v_currency := coalesce(nullif(p_payment_currency, ''), item.currency);
  v_price := item.price;
  if item.secondary_price > 0 then
    if item.currency = 'country_kr' then raise exception 'Nieprawidłowa alternatywna waluta'; end if;
    if item.secondary_currency not in ('snowflakes', 'candy_canes') or item.secondary_currency = item.currency then
      raise exception 'Nieprawidłowa alternatywna waluta';
    end if;
    if v_currency = item.secondary_currency then
      v_price := item.secondary_price;
    elsif v_currency <> item.currency then
      raise exception 'Wybierz jedną z dostępnych walut';
    end if;
  elsif v_currency <> item.currency then
    raise exception 'Wybierz walutę przypisaną do przedmiotu';
  end if;

  if v_currency = 'country_kr' then
    if v_country is null then select country_id into v_country from public.profiles where id = u; end if;
    if v_country is null then raise exception 'Musisz posiadać państwo, aby kupić ten przedmiot'; end if;
    select balance into v_country_balance from public.countries where id = v_country for update;
    if v_country_balance is null or v_country_balance < v_price then raise exception 'Za mało KR w skarbcu państwa'; end if;
    update public.countries set balance = balance - v_price where id = v_country returning balance into v_country_balance;
  else
    insert into public.winter_fest_wallets(user_id, snowflakes, candy_canes)
    values (u, 0, 0) on conflict (user_id) do nothing;
    select * into w from public.winter_fest_wallets where user_id = u for update;
    if v_currency = 'snowflakes' and w.snowflakes < v_price then raise exception 'Za mało płatków śniegu'; end if;
    if v_currency = 'candy_canes' and w.candy_canes < v_price then raise exception 'Za mało lasek cukrowych'; end if;
    update public.winter_fest_wallets
    set snowflakes = snowflakes - case when v_currency = 'snowflakes' then v_price else 0 end,
        candy_canes = candy_canes - case when v_currency = 'candy_canes' then v_price else 0 end,
        updated_at = now()
    where user_id = u returning * into w;
  end if;

  if p_item_id = 'rocket' then
    insert into public.winter_fest_country_rockets(country_id, quantity)
    values (v_country, 1)
    on conflict (country_id) do update
      set quantity = public.winter_fest_country_rockets.quantity + 1, updated_at = now()
    returning quantity into v_missile_stock;
    if not found then raise exception 'Nie znaleziono państwa w Arsenale'; end if;
  else
    insert into public.winter_fest_inventory(event_id, user_id, item_id, quantity)
    values (event_key, u, p_item_id, 1)
    on conflict (event_id, user_id, item_id) do update
      set quantity = public.winter_fest_inventory.quantity + 1;
  end if;

  insert into public.winter_fest_transactions(
    event_id, user_id, currency, amount, balance_after, transaction_type,
    reference_type, reference_id, idempotency_key
  )
  values (
    event_key, u, v_currency, -v_price,
    case when v_currency = 'snowflakes' then w.snowflakes
         when v_currency = 'candy_canes' then w.candy_canes
         else v_country_balance::bigint end,
    'purchase', 'shop_item', p_item_id, p_idempotency_key
  );

  insert into public.winter_fest_audit_log(
    event_id, actor_id, target_user_id, action, entity_type, entity_id, details
  )
  values (
    event_key, u, u, 'purchase', 'shop_item', p_item_id,
    jsonb_build_object(
      'price', v_price, 'currency', v_currency,
      'listed_price', item.price, 'listed_currency', item.currency,
      'alternative_price', item.secondary_price, 'alternative_currency', item.secondary_currency,
      'country_balance_after', v_country_balance,
      'arsenal_missile_1', case when p_item_id = 'rocket' then v_missile_stock else null end
    )
  );

  return jsonb_build_object(
    'status', 'purchased', 'item_id', p_item_id, 'paid_price', v_price,
    'paid_currency', v_currency, 'destination', case when p_item_id = 'rocket' then 'arsenal' else 'inventory' end,
    'missile_1', v_missile_stock, 'snowflakes', w.snowflakes,
    'candy_canes', w.candy_canes, 'country_balance', v_country_balance
  );
end
$function$;

create or replace function public.winter_fest_purchase(p_item_id text, p_idempotency_key text)
returns jsonb
language sql
security definer
set search_path to 'public', 'auth'
as $function$
  select public.winter_fest_purchase(p_item_id, p_idempotency_key, null);
$function$;

revoke all on function public.winter_fest_purchase(text, text, text) from public, anon;
grant execute on function public.winter_fest_purchase(text, text, text) to authenticated;
revoke all on function public.winter_fest_purchase(text, text) from public, anon;
grant execute on function public.winter_fest_purchase(text, text) to authenticated;

notify pgrst, 'reload schema';
