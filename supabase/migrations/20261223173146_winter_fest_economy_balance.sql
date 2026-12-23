update public.winter_fest_missions
set snowflakes_reward = case id
  when 'daily_alliance' then 40 when 'daily_austria_map' then 25
  when 'daily_chat_greeting' then 20 when 'daily_fortification' then 40
  when 'daily_fresh_air' then 20 when 'daily_gift' then 40
  when 'daily_holiday_description' then 30 when 'daily_regions' then 40
  when 'daily_shrimp' then 30 when 'daily_snowman' then 40
  when 'daily_transfer' then 40 when 'daily_wishes' then 25
  when 'daily_youtube_like' then 20 when 'permanent_country_quiz' then 60
  when 'permanent_economic_cooperation' then 100 when 'permanent_flag_contest' then 40
  else snowflakes_reward end,
    candy_reward = case id
  when 'daily_alliance' then 8 when 'daily_austria_map' then 4
  when 'daily_chat_greeting' then 4 when 'daily_fortification' then 8
  when 'daily_fresh_air' then 4 when 'daily_gift' then 8
  when 'daily_holiday_description' then 6 when 'daily_regions' then 8
  when 'daily_shrimp' then 6 when 'daily_snowman' then 8
  when 'daily_transfer' then 8 when 'daily_wishes' then 4
  when 'daily_youtube_like' then 4 when 'permanent_country_quiz' then 8
  when 'permanent_economic_cooperation' then 15 when 'permanent_flag_contest' then 5
  else candy_reward end
where id in (
  'daily_alliance','daily_austria_map','daily_chat_greeting','daily_fortification',
  'daily_fresh_air','daily_gift','daily_holiday_description','daily_regions',
  'daily_shrimp','daily_snowman','daily_transfer','daily_wishes','daily_youtube_like',
  'permanent_country_quiz','permanent_economic_cooperation','permanent_flag_contest'
);

update public.winter_fest_shop_items
set price = case id when 'gift' then 300 when 'elf' then 750 when 'rocket' then 900
                    when 'sleigh' then 1300 when 'fort' then 4000 else price end,
    description = case id
      when 'gift' then 'Trzy losowania z puli nagród eventu.'
      when 'elf' then 'Dodaje 1 głos w wojnie; maksymalnie 5 aktywnych bonusów na państwo.'
      else description end,
    metadata = case
      when id='gift' then coalesce(metadata,'{}'::jsonb) || jsonb_build_object('price',300,'currency','candy_canes','reward_pool','winter_fest_2026')
      when id='elf' then (coalesce(metadata,'{}'::jsonb) - 'max_per_war') || jsonb_build_object('extra_votes',1,'max_per_country',5)
      else metadata end,
    updated_at = now()
where event_id='winter_fest_2026' and id in ('gift','elf','rocket','sleigh','fort');

create or replace function public.winter_fest_resolve_activity(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_admin uuid := auth.uid();
  v_s public.winter_fest_activity_sessions%rowtype;
  v_count integer;
  v_user record;
  v_snow integer;
  v_candy integer;
  v_awarded integer := 0;
begin
  if v_admin is null or not exists(
    select 1 from public.user_roles
    where user_id = v_admin and role in ('ADMIN','MAIN_ADMIN')
  ) then raise exception 'Brak uprawnień'; end if;

  select * into v_s from public.winter_fest_activity_sessions
  where id = p_session_id for update;
  if not found or v_s.status <> 'active' then raise exception 'Sesja nie jest aktywna'; end if;

  select count(*) into v_count from public.winter_fest_activity_votes
  where session_id = p_session_id and vote_value = 'yes';

  if v_count < v_s.target_votes then
    update public.winter_fest_activity_sessions
    set status='resolved',result=jsonb_build_object('success',false,'votes',v_count)
    where id=p_session_id;
    return jsonb_build_object('status','failed','votes',v_count,'required',v_s.target_votes);
  end if;

  for v_user in select user_id from public.winter_fest_activity_votes
                where session_id=p_session_id and vote_value='yes'
  loop
    v_snow := case v_s.activity_type when 'snowman' then 35 when 'santa_boss' then 200 else 0 end;
    v_candy := case v_s.activity_type when 'snowman' then 8 when 'santa_boss' then 50 else 0 end;

    if v_s.activity_type='snowman' and random()<0.05 then
      v_snow:=v_snow+25; v_candy:=v_candy+10;
    end if;
    if v_s.activity_type='santa_boss' and random()<0.20 then v_snow:=v_snow+50; end if;
    if v_s.activity_type='santa_boss' and random()<0.10 then v_candy:=v_candy+20; end if;

    insert into public.winter_fest_wallets(user_id,snowflakes,candy_canes)
    values(v_user.user_id,0,0) on conflict(user_id) do nothing;
    update public.winter_fest_wallets
    set snowflakes=snowflakes+v_snow,candy_canes=candy_canes+v_candy,updated_at=now()
    where user_id=v_user.user_id;

    insert into public.winter_fest_claims(user_id,claim_type,claim_key,snowflakes,candy_canes)
    values(v_user.user_id,'activity',v_s.activity_type||':'||v_s.session_date::text||':'||p_session_id::text,v_snow,v_candy)
    on conflict do nothing;

    if found then
      insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key)
      select 'winter_fest_2026',v_user.user_id,'snowflakes',v_snow,w.snowflakes,'activity_reward','activity',p_session_id::text,
             'activity:'||p_session_id||':'||v_user.user_id||':snow'
      from public.winter_fest_wallets w where w.user_id=v_user.user_id and v_snow>0;
      insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key)
      select 'winter_fest_2026',v_user.user_id,'candy_canes',v_candy,w.candy_canes,'activity_reward','activity',p_session_id::text,
             'activity:'||p_session_id||':'||v_user.user_id||':candy'
      from public.winter_fest_wallets w where w.user_id=v_user.user_id and v_candy>0;
      v_awarded:=v_awarded+1;
    end if;
  end loop;

  update public.winter_fest_activity_sessions
  set status='resolved',result=jsonb_build_object('success',true,'votes',v_count,'participants_rewarded',v_awarded)
  where id=p_session_id;
  insert into public.winter_fest_audit_log(event_id,actor_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_admin,'activity_resolved','activity',p_session_id::text,jsonb_build_object('votes',v_count,'rewarded',v_awarded));
  return jsonb_build_object('status','resolved','votes',v_count,'rewarded',v_awarded);
end
$function$;
