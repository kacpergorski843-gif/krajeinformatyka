-- Winter Fest follow-up repairs: placements, mission review accounting, daily restore,
-- seven-day login streak, fourth permanent mission, Santa Shoot removal and rocket metadata.
create table if not exists public.winter_fest_placements (
 id uuid primary key default gen_random_uuid(), event_id text not null default 'winter_fest_2026',
 user_id uuid not null references public.profiles(id) on delete cascade,
 country_id uuid not null references public.countries(id) on delete cascade,
 region_id uuid not null references public.regions(id) on delete cascade,
 item_id text not null check(item_id in ('gift_factory','coal_factory')),
 production_per_day numeric not null check(production_per_day>0),
 production_currency text not null check(production_currency in ('KR','coal')), placed_at timestamptz not null default now()
);
create index if not exists winter_fest_placements_country_idx on public.winter_fest_placements(country_id);
alter table public.winter_fest_placements enable row level security;
drop policy if exists winter_fest_placements_read on public.winter_fest_placements;
create policy winter_fest_placements_read on public.winter_fest_placements for select to authenticated
using(country_id=(select country_id from public.profiles where id=auth.uid()) or public.is_admin(auth.uid()));
grant select on public.winter_fest_placements to authenticated;
revoke insert,update,delete on public.winter_fest_placements from anon,authenticated;

create or replace function public.winter_fest_place_reward(p_inventory_id uuid,p_region_id uuid)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_country uuid; v_inv public.winter_fest_inventory%rowtype;
 v_region public.regions%rowtype; v_amount numeric; v_currency text; v_rate numeric;
begin
 if v_user is null then raise exception 'Wymagane logowanie'; end if;
 select country_id into v_country from public.profiles where id=v_user;
 if v_country is null then raise exception 'Najpierw musisz posiadać państwo'; end if;
 select * into v_inv from public.winter_fest_inventory where id=p_inventory_id and user_id=v_user and event_id='winter_fest_2026' and quantity>0 for update;
 if not found then raise exception 'Przedmiot nie jest dostępny w ekwipunku'; end if;
 select * into v_region from public.regions where id=p_region_id and country_id=v_country for update;
 if not found then raise exception 'Wybierz region należący do Twojego państwa'; end if;
 if v_inv.item_id in ('gift_reward_opl_5','gift_reward_opl_10') then
  v_amount:=case when v_inv.item_id='gift_reward_opl_5' then 5 else 10 end;
  update public.regions set aa_defense=aa_defense+v_amount where id=p_region_id;
  update public.winter_fest_inventory set quantity=quantity-1 where id=v_inv.id;
  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_user,v_user,'gift_opl_placed','region',p_region_id::text,jsonb_build_object('amount',v_amount,'inventory_id',v_inv.id));
  return jsonb_build_object('status','placed','item_id',v_inv.item_id,'region_id',p_region_id,'amount',v_amount);
 end if;
 if v_inv.item_id='gift_factory' then v_currency:='KR'; v_rate:=500000000000;
 elsif v_inv.item_id='coal_factory' then v_currency:='coal'; v_rate:=200;
 else raise exception 'Ten przedmiot nie wymaga rozmieszczenia'; end if;
 insert into public.winter_fest_placements(event_id,user_id,country_id,region_id,item_id,production_per_day,production_currency)
 values('winter_fest_2026',v_user,v_country,p_region_id,v_inv.item_id,v_rate,v_currency);
 update public.winter_fest_inventory set quantity=quantity-1 where id=v_inv.id;
 insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
 values('winter_fest_2026',v_user,v_user,'gift_building_placed','region',p_region_id::text,jsonb_build_object('item_id',v_inv.item_id,'production_per_day',v_rate,'currency',v_currency,'inventory_id',v_inv.id));
 return jsonb_build_object('status','placed','item_id',v_inv.item_id,'region_id',p_region_id,'production_per_day',v_rate,'currency',v_currency);
end $$;
revoke all on function public.winter_fest_place_reward(uuid,uuid) from public,anon;
grant execute on function public.winter_fest_place_reward(uuid,uuid) to authenticated;

create table if not exists public.winter_fest_login_streaks(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 last_claim_date date not null, streak_days integer not null default 1 check(streak_days between 0 and 7),
 updated_at timestamptz not null default now()
);
alter table public.winter_fest_login_streaks enable row level security;
drop policy if exists winter_fest_login_streaks_read on public.winter_fest_login_streaks;
create policy winter_fest_login_streaks_read on public.winter_fest_login_streaks for select to authenticated
using(user_id=auth.uid() or public.is_admin(auth.uid()));
grant select on public.winter_fest_login_streaks to authenticated;

do $$
declare d text; old text; new text;
begin
 select pg_get_functiondef('public.winter_fest_claim_daily()'::regprocedure) into d;
 d:=replace(d,'  w public.winter_fest_wallets%rowtype;','  w public.winter_fest_wallets%rowtype;'||chr(10)||'  v_streak integer; v_bonus boolean:=false;');
 d:=replace(d,'''daily_login:'' || day_key || '':snowflakes''','''daily_login:'' || claim_id::text || '':snowflakes''');
 d:=replace(d,'''daily_login:'' || day_key || '':candy_canes''','''daily_login:'' || claim_id::text || '':candy_canes''');
 old:='  return jsonb_build_object(''snowflakes'', 50, ''candy_canes'', 10, ''day'', day_key, ''claim_id'', claim_id);';
 new:=$x$  insert into public.winter_fest_login_streaks(user_id,last_claim_date,streak_days)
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
  return jsonb_build_object('snowflakes',50,'candy_canes',10,'day',day_key,'claim_id',claim_id,
    'streak_days',v_streak,'streak_bonus',v_bonus,'bonus_snowflakes',case when v_bonus then 200 else 0 end,
    'bonus_candy_canes',case when v_bonus then 50 else 0 end);$x$;
 if position(old in d)=0 then raise exception 'Nie znaleziono końca winter_fest_claim_daily'; end if;
 d:=replace(d,old,new);
 execute d;
end $$;

create or replace function public.winter_fest_admin_restore_daily(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare admin_id uuid:=auth.uid(); day_key text:=(now() at time zone 'Europe/Warsaw')::date::text;
 c public.winter_fest_claims%rowtype; w public.winter_fest_wallets%rowtype;
begin
 if admin_id is null or not exists(select 1 from public.user_roles where user_id=admin_id and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień administratora'; end if;
 select * into c from public.winter_fest_claims where user_id=p_user_id and claim_type='daily_login' and claim_key=day_key for update;
 if not found then return jsonb_build_object('status','not_claimed','was_claimed',false); end if;
 select * into w from public.winter_fest_wallets where user_id=p_user_id for update;
 if w.snowflakes<c.snowflakes or w.candy_canes<c.candy_canes then raise exception 'Gracz wydał już część nagrody. Wymaga ręcznego rozliczenia.'; end if;
 update public.winter_fest_wallets set snowflakes=snowflakes-c.snowflakes,candy_canes=candy_canes-c.candy_canes,updated_at=now() where user_id=p_user_id returning * into w;
 insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key,metadata)
 values('winter_fest_2026',p_user_id,'snowflakes',-c.snowflakes,w.snowflakes,'daily_login_reversal','claim',c.id::text,'daily_restore:'||c.id::text||':snow',jsonb_build_object('admin_id',admin_id,'day',day_key)),
 ('winter_fest_2026',p_user_id,'candy_canes',-c.candy_canes,w.candy_canes,'daily_login_reversal','claim',c.id::text,'daily_restore:'||c.id::text||':candy',jsonb_build_object('admin_id',admin_id,'day',day_key));
 delete from public.winter_fest_claims where id=c.id;
 insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
 values('winter_fest_2026',admin_id,p_user_id,'daily_login_restored','claim',c.id::text,jsonb_build_object('reversed_snowflakes',c.snowflakes,'reversed_candy_canes',c.candy_canes,'day',day_key));
 insert into public.app_update_log(source,actor_id,actor_label,summary,details)
 values('admin',admin_id,'Administrator','Przywrócono dzienną nagrodę Winter Fest',jsonb_build_object('user_id',p_user_id,'day',day_key,'was_claimed',true,'reversed',true));
 return jsonb_build_object('status','restored','was_claimed',true,'reversed',true);
end $$;

create or replace function public.winter_fest_review_submission(p_submission_id uuid,p_approve boolean,p_note text default '')
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare uid uuid:=auth.uid(); s public.winter_fest_mission_submissions%rowtype; m public.winter_fest_missions%rowtype;
 claim_id uuid; w public.winter_fest_wallets%rowtype; k text;
begin
 if uid is null or not exists(select 1 from public.user_roles where user_id=uid and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień administratora'; end if;
 select * into s from public.winter_fest_mission_submissions where id=p_submission_id for update;
 if not found or s.status<>'pending' then raise exception 'Zgłoszenie nie istnieje lub zostało już rozpatrzone'; end if;
 select * into m from public.winter_fest_missions where id=s.mission_id;
 if not found then raise exception 'Misja nie istnieje'; end if;
 update public.winter_fest_mission_submissions set status=case when p_approve then 'approved' else 'rejected' end,reviewed_by=uid,reviewed_at=now(),review_note=left(coalesce(p_note,''),500) where id=s.id;
 if p_approve then
  k:='submission:'||s.id::text;
  insert into public.winter_fest_claims(user_id,claim_type,claim_key,snowflakes,candy_canes) values(s.user_id,'mission',k,m.snowflakes_reward,m.candy_reward) returning id into claim_id;
  insert into public.winter_fest_wallets(user_id) values(s.user_id) on conflict(user_id) do nothing;
  update public.winter_fest_wallets set snowflakes=snowflakes+m.snowflakes_reward,candy_canes=candy_canes+m.candy_reward,updated_at=now() where user_id=s.user_id returning * into w;
  if m.snowflakes_reward>0 then
   insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key,metadata)
   values('winter_fest_2026',s.user_id,'snowflakes',m.snowflakes_reward,w.snowflakes,'mission_submission_reward','submission',s.id::text,'submission:'||s.id::text||':snow',jsonb_build_object('mission_id',m.id,'mission_title',m.title,'claim_id',claim_id));
  end if;
  if m.candy_reward>0 then
   insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key,metadata)
   values('winter_fest_2026',s.user_id,'candy_canes',m.candy_reward,w.candy_canes,'mission_submission_reward','submission',s.id::text,'submission:'||s.id::text||':candy',jsonb_build_object('mission_id',m.id,'mission_title',m.title,'claim_id',claim_id));
  end if;
 end if;
 insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
 values('winter_fest_2026',uid,s.user_id,case when p_approve then 'mission_submission_approved' else 'mission_submission_rejected' end,'mission_submission',s.id::text,
 jsonb_build_object('mission_id',s.mission_id,'note',left(coalesce(p_note,''),500),'snowflakes',case when p_approve then m.snowflakes_reward else 0 end,'candy_canes',case when p_approve then m.candy_reward else 0 end));
 return jsonb_build_object('status',case when p_approve then 'approved' else 'rejected' end,'claim_id',claim_id);
end $$;

do $$
declare d text; old text; new text;
begin
 select pg_get_functiondef('public.run_daily_economy(date)'::regprocedure) into d;
 d:=replace(d,'  v_label text;','  v_label text;'||chr(10)||'  v_winter_kr numeric := 0;'||chr(10)||'  v_winter_coal numeric := 0;');
 old:='    v_income := floor(v_income * (1 + v_bonus / 100));';
 new:=$x$    select coalesce(sum(production_per_day) filter(where production_currency='KR'),0),
           coalesce(sum(production_per_day) filter(where production_currency='coal'),0)
      into v_winter_kr,v_winter_coal from public.winter_fest_placements where country_id=r.country_id;
    v_income := floor(v_income * (1 + v_bonus / 100)) + v_winter_kr;$x$;
 if position(old in d)=0 then raise exception 'Nie znaleziono income marker'; end if;
 d:=replace(d,old,new);
 old:='        coal = coal + r.coal_prod - v_upkeep,';
 new:='        coal = coal + r.coal_prod + v_winter_coal - v_upkeep,';
 if position(old in d)=0 then raise exception 'Nie znaleziono coal marker'; end if;
 d:=replace(d,old,new);
 execute d;
end $$;

update public.winter_fest_shop_items set metadata=jsonb_set(coalesce(metadata,'{}'::jsonb),'{rebuild_lock_hours}','24'::jsonb,true),
description='Osobna Rakieta Renifera. Po zakupie trafia do Arsenału, niszczy dokładnie 3 budynki w jednym wrogim regionie i blokuje odbudowę tych slotów na 24 godziny. Limit zakupu: 2 dziennie.',updated_at=now()
where event_id='winter_fest_2026' and id='rocket';

insert into public.winter_fest_missions(id,title,description,mission_type,verification,snowflakes_reward,candy_reward,active)
values('permanent_holiday_knowledge','Wiedza świąteczna','Przygotuj i opublikuj świąteczny materiał o tradycjach lub geografii świąt.','permanent','admin',300,60,true)
on conflict(id) do update set title=excluded.title,description=excluded.description,mission_type=excluded.mission_type,verification=excluded.verification,snowflakes_reward=excluded.snowflakes_reward,candy_reward=excluded.candy_reward,active=true;

do $$ declare d text; begin
 select pg_get_functiondef('public.winter_fest_open_activity(text,date,timestamp with time zone,timestamp with time zone)'::regprocedure) into d;
 d:=replace(d,'''snowman'',''santa_boss'',''santa_shoot''','''snowman'',''santa_boss''');
 d:=replace(d,'v_target:=case p_activity when ''snowman'' then 15 when ''santa_boss'' then 50 else 1 end;','v_target:=case p_activity when ''snowman'' then 15 when ''santa_boss'' then 50 end;');
 execute d;
end $$;
notify pgrst,'reload schema';
