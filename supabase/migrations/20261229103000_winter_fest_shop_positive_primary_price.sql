create or replace function public.winter_fest_admin_save_shop_item(
  p_id text, p_name text, p_description text, p_price bigint, p_currency text,
  p_secondary_price bigint, p_secondary_currency text, p_item_type text,
  p_active boolean, p_metadata jsonb
)
returns text
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  u uuid := auth.uid();
begin
  if not public.winter_fest_access_allowed() then
    raise exception 'Winter Fest został zakończony';
  end if;
  if u is null or not exists (
    select 1 from public.user_roles
    where user_id = u and role in ('ADMIN', 'MAIN_ADMIN')
  ) then
    raise exception 'Brak uprawnień';
  end if;
  if p_id is null or p_id !~ '^[a-z0-9_-]{2,64}$'
    or length(trim(p_name)) not between 2 and 100
    or p_price is null or p_price <= 0
    or p_secondary_price is null or p_secondary_price < 0
    or p_currency not in ('snowflakes', 'candy_canes', 'country_kr')
    or (p_secondary_price > 0 and (
      p_secondary_currency not in ('snowflakes', 'candy_canes')
      or p_secondary_currency = p_currency
    ))
  then
    raise exception 'Nieprawidłowe dane przedmiotu. Cena podstawowa musi być większa od zera.';
  end if;
  insert into public.winter_fest_shop_items(
    event_id, id, name, description, price, currency, secondary_price,
    secondary_currency, item_type, active, metadata
  )
  values (
    'winter_fest_2026', p_id, trim(p_name), coalesce(p_description, ''),
    p_price, p_currency, p_secondary_price, nullif(p_secondary_currency, ''),
    coalesce(p_item_type, 'item'), coalesce(p_active, true),
    coalesce(p_metadata, '{}'::jsonb)
  )
  on conflict (id) do update set
    name = excluded.name, description = excluded.description,
    price = excluded.price, currency = excluded.currency,
    secondary_price = excluded.secondary_price,
    secondary_currency = excluded.secondary_currency,
    item_type = excluded.item_type, active = excluded.active,
    metadata = excluded.metadata, updated_at = now();
  return p_id;
end;
$function$;