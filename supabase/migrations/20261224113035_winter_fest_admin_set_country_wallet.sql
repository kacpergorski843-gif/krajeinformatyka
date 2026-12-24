create or replace function public.winter_fest_admin_set_country_wallet(
  p_country_id uuid,
  p_currency text,
  p_balance bigint,
  p_reason text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_admin uuid := auth.uid();
  v_user uuid;
  v_current bigint;
  v_delta bigint;
  v_result jsonb;
begin
  if v_admin is null or not exists (
    select 1 from public.user_roles
    where user_id = v_admin and role in ('ADMIN', 'MAIN_ADMIN')
  ) then
    raise exception 'Brak uprawnień administratora';
  end if;

  if p_country_id is null
    or p_currency not in ('snowflakes', 'candy_canes')
    or p_balance is null
    or p_balance < 0
    or p_balance > 1000000
    or nullif(trim(p_reason), '') is null
    or p_idempotency_key is null
    or length(p_idempotency_key) < 8
  then
    raise exception 'Nieprawidłowe dane salda';
  end if;

  select id into v_user
  from public.profiles
  where country_id = p_country_id
  order by created_at asc, id asc
  limit 1;

  if v_user is null then
    raise exception 'Ten kraj nie ma przypisanego gracza – nie można wskazać pierwszego władcy';
  end if;

  insert into public.winter_fest_wallets(user_id, snowflakes, candy_canes)
  values (v_user, 0, 0)
  on conflict (user_id) do nothing;

  perform 1 from public.winter_fest_wallets where user_id = v_user for update;

  if p_currency = 'snowflakes' then
    select snowflakes into v_current from public.winter_fest_wallets where user_id = v_user;
  else
    select candy_canes into v_current from public.winter_fest_wallets where user_id = v_user;
  end if;

  v_delta := p_balance - v_current;

  if v_delta = 0 then
    return jsonb_build_object('status', 'unchanged', 'balance_after', v_current);
  end if;

  v_result := public.winter_fest_admin_adjust_wallet(
    v_user,
    p_currency,
    v_delta,
    'Ustawienie salda kraju przez administratora: ' || trim(p_reason),
    p_idempotency_key
  );

  insert into public.winter_fest_audit_log(
    event_id, actor_id, target_user_id, action, entity_type, entity_id, details
  ) values (
    'winter_fest_2026', v_admin, v_user, 'country_wallet_set',
    'country', p_country_id::text,
    jsonb_build_object(
      'currency', p_currency,
      'previous_balance', v_current,
      'new_balance', p_balance,
      'reason', trim(p_reason)
    )
  );

  return v_result || jsonb_build_object('status', 'set', 'balance_after', p_balance);
end;
$$;

revoke all on function public.winter_fest_admin_set_country_wallet(uuid, text, bigint, text, text) from public, anon;
grant execute on function public.winter_fest_admin_set_country_wallet(uuid, text, bigint, text, text) to authenticated;
