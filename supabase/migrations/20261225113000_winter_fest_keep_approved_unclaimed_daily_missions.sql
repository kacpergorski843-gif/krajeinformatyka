create or replace function public.winter_fest_get_daily_mission()
returns setof public.winter_fest_missions
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := auth.uid();
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
  v_mission public.winter_fest_missions%rowtype;
begin
  if v_user is null then raise exception 'Zaloguj się'; end if;
  if not public.winter_fest_access_allowed() or v_day > date '2026-12-31' then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if not exists (select 1 from public.winter_fest_mission_assignments where user_id = v_user and assigned_on = v_day) then
    select m.* into v_mission from public.winter_fest_missions m
    where m.active and m.mission_type = 'daily'
      and (m.id <> 'daily_wishes' or v_day = date '2026-12-24')
      and not exists (select 1 from public.winter_fest_mission_assignments a where a.user_id = v_user and a.mission_id = m.id)
      and not exists (select 1 from public.winter_fest_mission_completions c where c.user_id = v_user and c.mission_id = m.id)
      and not exists (select 1 from public.winter_fest_claims c where c.user_id = v_user and c.claim_type in ('mission','mission_auto') and (c.claim_key = m.id or c.claim_key like m.id || ':%'))
      and not exists (select 1 from public.winter_fest_mission_submissions s where s.user_id = v_user and s.mission_id = m.id)
    order by case when m.id = 'daily_wishes' then 0 else 1 end, md5(v_user::text || v_day::text || m.id) limit 1;
    if found then insert into public.winter_fest_mission_assignments(user_id,mission_id,assigned_on) values(v_user,v_mission.id,v_day); end if;
  end if;
  return query select m.* from public.winter_fest_mission_assignments a join public.winter_fest_missions m on m.id=a.mission_id
    where a.user_id=v_user and a.assigned_on<=v_day and m.active and (m.id <> 'daily_wishes' or v_day=date '2026-12-24')
      and not exists (select 1 from public.winter_fest_claims c where c.user_id=v_user and c.claim_type in ('mission','mission_auto') and (c.claim_key=m.id or c.claim_key like m.id || ':%'))
    order by a.assigned_on,a.created_at;
end;
$function$;

create or replace function public.winter_fest_claim_mission(p_mission_id text)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_user uuid := auth.uid(); v_mission public.winter_fest_missions%rowtype; v_key text; v_claim_id uuid;
  v_wallet public.winter_fest_wallets%rowtype; v_day date := (now() at time zone 'Europe/Warsaw')::date;
begin
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if v_user is null then raise exception 'Zaloguj się'; end if;
  if v_day > date '2026-12-31' then raise exception 'Event zakończony'; end if;
  select * into v_mission from public.winter_fest_missions where id=p_mission_id and active=true;
  if not found then raise exception 'Misja nie istnieje lub jest nieaktywna'; end if;
  if v_mission.id='daily_wishes' and v_day<>date '2026-12-24' then raise exception 'Misja Wyślij życzenia jest dostępna tylko 24 grudnia'; end if;
  if v_mission.mission_type='daily' then
    select completion_key into v_key from public.winter_fest_mission_completions where user_id=v_user and mission_id=v_mission.id order by completed_at desc limit 1;
    if v_key is null then raise exception 'Misja nie została jeszcze zatwierdzona'; end if;
  else
    v_key := case when v_mission.id='permanent_country_quiz' then v_mission.id || ':' || v_day::text else v_mission.id end;
  end if;
  if exists(select 1 from public.winter_fest_mission_completions c where c.user_id=v_user and c.mission_id=v_mission.id and c.completion_key<>v_key)
    or exists(select 1 from public.winter_fest_claims c where c.user_id=v_user and c.claim_type in ('mission','mission_auto') and c.claim_key<>v_key and (c.claim_key=v_mission.id or c.claim_key like v_mission.id || ':%'))
    then raise exception 'Tej misji nie można wykonać ponownie'; end if;
  if not exists(select 1 from public.winter_fest_mission_completions where user_id=v_user and mission_id=v_mission.id and completion_key=v_key)
    then raise exception 'Misja nie została jeszcze zatwierdzona'; end if;
  insert into public.winter_fest_claims(user_id,claim_type,claim_key,snowflakes,candy_canes) values(v_user,'mission',v_key,v_mission.snowflakes_reward,v_mission.candy_reward)
    on conflict(user_id,claim_type,claim_key) do nothing returning id into v_claim_id;
  if v_claim_id is null then raise exception 'Nagroda została już odebrana'; end if;
  insert into public.winter_fest_wallets(user_id,snowflakes,candy_canes) values(v_user,v_mission.snowflakes_reward,v_mission.candy_reward)
    on conflict(user_id) do update set snowflakes=public.winter_fest_wallets.snowflakes+excluded.snowflakes,candy_canes=public.winter_fest_wallets.candy_canes+excluded.candy_canes,updated_at=now() returning * into v_wallet;
  if v_mission.snowflakes_reward>0 then
    insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key,metadata)
    values('winter_fest_2026',v_user,'snowflakes',v_mission.snowflakes_reward,v_wallet.snowflakes,'mission_reward','claim',v_claim_id::text,'mission:'||v_claim_id::text||':snowflakes',jsonb_build_object('mission_id',v_mission.id,'mission_title',v_mission.title,'claim_key',v_key,'claim_id',v_claim_id));
  end if;
  if v_mission.candy_reward>0 then
    insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key,metadata)
    values('winter_fest_2026',v_user,'candy_canes',v_mission.candy_reward,v_wallet.candy_canes,'mission_reward','claim',v_claim_id::text,'mission:'||v_claim_id::text||':candy_canes',jsonb_build_object('mission_id',v_mission.id,'mission_title',v_mission.title,'claim_key',v_key,'claim_id',v_claim_id));
  end if;
  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_user,v_user,'mission_reward_claim','mission',v_mission.id,jsonb_build_object('mission_title',v_mission.title,'claim_key',v_key,'claim_id',v_claim_id,'snowflakes',v_mission.snowflakes_reward,'candy_canes',v_mission.candy_reward,'wallet_after',jsonb_build_object('snowflakes',v_wallet.snowflakes,'candy_canes',v_wallet.candy_canes)));
  return jsonb_build_object('status','claimed','claim_id',v_claim_id);
end;
$function$;
notify pgrst, 'reload schema';