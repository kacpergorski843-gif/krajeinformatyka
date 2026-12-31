create table if not exists public.winter_fest_entry_gifts (
  user_id uuid not null references auth.users(id) on delete cascade,
  gift_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, gift_date)
);

alter table public.winter_fest_entry_gifts enable row level security;
revoke all on public.winter_fest_entry_gifts from public, anon, authenticated;

create or replace function public.winter_fest_claim_december_31_entry_gift()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_date date := (now() at time zone 'Europe/Warsaw')::date;
  v_claimed_user uuid;
  v_inventory_id uuid;
begin
  if v_user is null then
    raise exception 'Wymagane logowanie';
  end if;

  if v_date <> date '2026-12-31' then
    raise exception 'Darmowy worek jest dostępny tylko 31 grudnia 2026';
  end if;

  if not public.winter_fest_access_allowed() then
    raise exception 'Winter Fest jest niedostępny';
  end if;

  insert into public.winter_fest_entry_gifts(user_id, gift_date)
  values (v_user, v_date)
  on conflict (user_id, gift_date) do nothing
  returning user_id into v_claimed_user;

  if v_claimed_user is null then
    return jsonb_build_object('status', 'already_received');
  end if;

  insert into public.winter_fest_inventory(event_id, user_id, item_id, quantity, metadata)
  values (
    'winter_fest_2026',
    v_user,
    'gift',
    1,
    jsonb_build_object('source', 'december_31_entry_gift', 'gift_date', v_date)
  )
  on conflict (event_id, user_id, item_id)
  do update set
    quantity = public.winter_fest_inventory.quantity + 1,
    metadata = coalesce(public.winter_fest_inventory.metadata, '{}'::jsonb)
      || jsonb_build_object('last_free_entry_gift_date', v_date)
  returning id into v_inventory_id;

  insert into public.winter_fest_audit_log(
    event_id, actor_id, target_user_id, action, entity_type, entity_id, details
  )
  values (
    'winter_fest_2026',
    v_user,
    v_user,
    'december_31_entry_gift_granted',
    'winter_fest_inventory',
    v_inventory_id::text,
    jsonb_build_object('item_id', 'gift', 'quantity', 1, 'gift_date', v_date)
  );

  return jsonb_build_object('status', 'granted', 'inventory_id', v_inventory_id);
end;
$function$;

revoke all on function public.winter_fest_claim_december_31_entry_gift() from public, anon;
grant execute on function public.winter_fest_claim_december_31_entry_gift() to authenticated;
