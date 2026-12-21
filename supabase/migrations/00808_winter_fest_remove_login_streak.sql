-- Remove the seven-day Winter Fest login streak and its bonus.
-- Keep the old streak table as inert historical data; daily login rewards remain 50 snowflakes + 10 candy canes.
do $$
declare d text;
begin
 d:=pg_get_functiondef('public.winter_fest_claim_daily()'::regprocedure);
 d:=replace(d, '  v_streak integer; v_bonus boolean:=false;'||chr(10), '');
 d:=replace(d, $old$  insert into public.winter_fest_login_streaks(user_id,last_claim_date,streak_days)
  values(uid,(now() at time zone 'Europe/Warsaw')::date,1)
  on conflict(user_id) do update set
   streak_days=case when winter_fest_login_streaks.last_claim_date=((now() at time zone 'Europe/Warsaw')::date-1)
     then winter_fest_login_streaks.streak_days+1 else 1 end,
   last_claim_date=(now() at time zone 'Europe/Warsaw')::date,updated_at=now()
  returning streak_days into v_streak;
  if v_streak>=7 then
   v_bonus:=true;
   update public.winter_fest_wallets set snowflakes=snowflakes+200,candy_canes=candy_canes+50,updated_at=now()
    where user_id=uid returning * into w;
   insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key,metadata)
   values('winter_fest_2026',uid,'snowflakes',200,w.snowflakes,'login_streak_bonus','streak',day_key,'streak:'||uid::text||':'||day_key||':snow',jsonb_build_object('streak_days',7)),
         ('winter_fest_2026',uid,'candy_canes',50,w.candy_canes,'login_streak_bonus','streak',day_key,'streak:'||uid::text||':'||day_key||':candy',jsonb_build_object('streak_days',7));
   update public.winter_fest_login_streaks set streak_days=0 where user_id=uid;
   insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
   values('winter_fest_2026',uid,uid,'login_streak_bonus','streak',day_key,jsonb_build_object('snowflakes',200,'candy_canes',50));
   v_streak:=0;
  end if;
$old$, '');
 d:=replace(d, $old$return jsonb_build_object('snowflakes',50,'candy_canes',10,'day',day_key,'claim_id',claim_id,
    'streak_days',v_streak,'streak_bonus',v_bonus,'bonus_snowflakes',case when v_bonus then 200 else 0 end,
    'bonus_candy_canes',case when v_bonus then 50 else 0 end);$old$, $new$return jsonb_build_object('snowflakes',50,'candy_canes',10,'day',day_key,'claim_id',claim_id);$new$);
 if position('login_streak_bonus' in d)>0 or position('winter_fest_login_streaks' in d)>0 then
   raise exception 'Could not remove all login streak logic';
 end if;
 execute d;
end $$;
