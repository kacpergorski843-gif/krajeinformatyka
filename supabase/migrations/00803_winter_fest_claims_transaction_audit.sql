-- Keep daily login and mission reward claims, wallet balances, transactions and audit
-- records in one database transaction. Claim uniqueness remains the idempotency guard.

create or replace function public.winter_fest_claim_daily()
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth'
as $function$
declare
  uid uuid := auth.uid();
  day_key text := (now() at time zone 'Europe/Warsaw')::date::text;
  claim_id uuid;
  w public.winter_fest_wallets%rowtype;
begin
  if uid is null then raise exception 'Zaloguj się'; end if;
  if (now() at time zone 'Europe/Warsaw')::date > date '2026-12-31' then
    raise exception 'Winter Fest został zakończony';
  end if;

  insert into public.winter_fest_wallets(user_id) values(uid)
  on conflict(user_id) do nothing;

  insert into public.winter_fest_claims(user_id, claim_type, claim_key, snowflakes, candy_canes)
  values(uid, 'daily_login', day_key, 50, 10)
  returning id into claim_id;

  update public.winter_fest_wallets
  set snowflakes = snowflakes + 50,
      candy_canes = candy_canes + 10,
      updated_at = now()
  where user_id = uid
  returning * into w;

  insert into public.winter_fest_transactions(
    event_id, user_id, currency, amount, balance_after, transaction_type,
    reference_type, reference_id, idempotency_key, metadata
  ) values
    ('winter_fest_2026', uid, 'snowflakes', 50, w.snowflakes, 'daily_login',
     'claim', claim_id::text, 'daily_login:' || day_key || ':snowflakes',
     jsonb_build_object('claim_id', claim_id, 'day', day_key)),
    ('winter_fest_2026', uid, 'candy_canes', 10, w.candy_canes, 'daily_login',
     'claim', claim_id::text, 'daily_login:' || day_key || ':candy_canes',
     jsonb_build_object('claim_id', claim_id, 'day', day_key));

  insert into public.winter_fest_audit_log(
    event_id, actor_id, target_user_id, action, entity_type, entity_id, details
  ) values (
    'winter_fest_2026', uid, uid, 'daily_login_claim', 'claim', claim_id::text,
    jsonb_build_object('day', day_key, 'snowflakes', 50, 'candy_canes', 10,
                       'wallet_after', jsonb_build_object('snowflakes', w.snowflakes, 'candy_canes', w.candy_canes))
  );

  return jsonb_build_object('snowflakes', 50, 'candy_canes', 10, 'day', day_key, 'claim_id', claim_id);
exception
  when unique_violation then
    raise exception 'Dzisiejsza nagroda została już odebrana';
end
$function$;

create or replace function public.winter_fest_claim_mission(p_mission_id text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth'
as $function$
declare
  uid uuid := auth.uid();
  m public.winter_fest_missions%rowtype;
  k text;
  claim_id uuid;
  w public.winter_fest_wallets%rowtype;
begin
  if uid is null then raise exception 'Zaloguj się'; end if;
  if (now() at time zone 'Europe/Warsaw')::date > date '2026-12-31' then
    raise exception 'Event zakończony';
  end if;

  select * into m
  from public.winter_fest_missions
  where id = p_mission_id and active = true;
  if not found then raise exception 'Misja nie istnieje lub jest nieaktywna'; end if;

  k := case
    when m.mission_type = 'daily' or m.id = 'permanent_country_quiz'
      then m.id || ':' || (now() at time zone 'Europe/Warsaw')::date::text
    else m.id
  end;

  if not exists (
    select 1 from public.winter_fest_mission_completions
    where user_id = uid and mission_id = m.id and completion_key = k
  ) then
    raise exception 'Misja nie została jeszcze zatwierdzona';
  end if;

  insert into public.winter_fest_claims(user_id, claim_type, claim_key, snowflakes, candy_canes)
  values(uid, 'mission', k, m.snowflakes_reward, m.candy_reward)
  on conflict(user_id, claim_type, claim_key) do nothing
  returning id into claim_id;

  if claim_id is null then raise exception 'Nagroda została już odebrana'; end if;

  insert into public.winter_fest_wallets(user_id, snowflakes, candy_canes)
  values(uid, m.snowflakes_reward, m.candy_reward)
  on conflict(user_id) do update set
    snowflakes = public.winter_fest_wallets.snowflakes + excluded.snowflakes,
    candy_canes = public.winter_fest_wallets.candy_canes + excluded.candy_canes,
    updated_at = now()
  returning * into w;

  if m.snowflakes_reward > 0 then
    insert into public.winter_fest_transactions(
      event_id, user_id, currency, amount, balance_after, transaction_type,
      reference_type, reference_id, idempotency_key, metadata
    ) values (
      'winter_fest_2026', uid, 'snowflakes', m.snowflakes_reward, w.snowflakes,
      'mission_reward', 'claim', claim_id::text,
      'mission:' || claim_id::text || ':snowflakes',
      jsonb_build_object('mission_id', m.id, 'mission_title', m.title, 'claim_key', k, 'claim_id', claim_id)
    );
  end if;

  if m.candy_reward > 0 then
    insert into public.winter_fest_transactions(
      event_id, user_id, currency, amount, balance_after, transaction_type,
      reference_type, reference_id, idempotency_key, metadata
    ) values (
      'winter_fest_2026', uid, 'candy_canes', m.candy_reward, w.candy_canes,
      'mission_reward', 'claim', claim_id::text,
      'mission:' || claim_id::text || ':candy_canes',
      jsonb_build_object('mission_id', m.id, 'mission_title', m.title, 'claim_key', k, 'claim_id', claim_id)
    );
  end if;

  insert into public.winter_fest_audit_log(
    event_id, actor_id, target_user_id, action, entity_type, entity_id, details
  ) values (
    'winter_fest_2026', uid, uid, 'mission_reward_claim', 'mission', m.id,
    jsonb_build_object(
      'mission_title', m.title, 'claim_key', k, 'claim_id', claim_id,
      'snowflakes', m.snowflakes_reward, 'candy_canes', m.candy_reward,
      'wallet_after', jsonb_build_object('snowflakes', w.snowflakes, 'candy_canes', w.candy_canes)
    )
  );

  return jsonb_build_object('status', 'claimed', 'claim_id', claim_id);
end
$function$;

revoke all on function public.winter_fest_claim_daily() from public, anon;
revoke all on function public.winter_fest_claim_mission(text) from public, anon;
grant execute on function public.winter_fest_claim_daily() to authenticated;
grant execute on function public.winter_fest_claim_mission(text) to authenticated;
