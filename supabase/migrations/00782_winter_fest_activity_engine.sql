create or replace function public.winter_fest_open_activity(p_activity text,p_session_date date,p_starts_at timestamptz,p_ends_at timestamptz)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_id uuid; v_admin uuid:=auth.uid(); v_target integer;
begin
 if v_admin is null or not exists(select 1 from public.user_roles where user_id=v_admin and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień'; end if;
 if p_activity not in ('snowman','santa_boss','santa_shoot') or p_ends_at<=p_starts_at then raise exception 'Nieprawidłowa sesja'; end if;
 v_target:=case p_activity when 'snowman' then 15 when 'santa_boss' then 50 else 1 end;
 insert into public.winter_fest_activity_sessions(event_id,activity_type,session_date,starts_at,ends_at,target_votes,status)
 values('winter_fest_2026',p_activity,p_session_date,p_starts_at,p_ends_at,v_target,'active')
 on conflict(event_id,activity_type,session_date) do update set starts_at=excluded.starts_at,ends_at=excluded.ends_at
 returning id into v_id;
 insert into public.winter_fest_audit_log(event_id,actor_id,action,entity_type,entity_id,details)
 values('winter_fest_2026',v_admin,'activity_opened','activity',v_id::text,jsonb_build_object('type',p_activity,'date',p_session_date));
 return v_id;
end $$;
create or replace function public.winter_fest_cast_vote(p_session_id uuid,p_vote_value text default 'yes')
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_session public.winter_fest_activity_sessions%rowtype; v_rows integer;
begin
 if v_user is null then raise exception 'Wymagane logowanie'; end if;
 select * into v_session from public.winter_fest_activity_sessions where id=p_session_id for update;
 if not found or v_session.status<>'active' or now()<v_session.starts_at or now()>v_session.ends_at then raise exception 'Aktywność nie jest dostępna'; end if;
 if p_vote_value not in ('yes','no') then raise exception 'Nieprawidłowy głos'; end if;
 insert into public.winter_fest_activity_votes(session_id,user_id,vote_value) values(p_session_id,v_user,p_vote_value) on conflict(session_id,user_id) do nothing;
 get diagnostics v_rows = row_count;
 if v_rows=0 then return jsonb_build_object('status','already_voted'); end if;
 return jsonb_build_object('status','voted','votes',(select count(*) from public.winter_fest_activity_votes where session_id=p_session_id and vote_value='yes'));
end $$;
create or replace function public.winter_fest_resolve_activity(p_session_id uuid)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=auth.uid(); v_s public.winter_fest_activity_sessions%rowtype; v_count integer; v_user record; v_snow integer; v_candy integer; v_awarded integer:=0; v_claim_id uuid;
begin
 if v_admin is null or not exists(select 1 from public.user_roles where user_id=v_admin and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień'; end if;
 select * into v_s from public.winter_fest_activity_sessions where id=p_session_id for update;
 if not found or v_s.status<>'active' then raise exception 'Sesja nie jest aktywna'; end if;
 select count(*) into v_count from public.winter_fest_activity_votes where session_id=p_session_id and vote_value='yes';
 if v_count<v_s.target_votes then
  update public.winter_fest_activity_sessions set status='resolved',result=jsonb_build_object('success',false,'votes',v_count) where id=p_session_id;
  return jsonb_build_object('status','failed','votes',v_count,'required',v_s.target_votes);
 end if;
 for v_user in select user_id from public.winter_fest_activity_votes where session_id=p_session_id and vote_value='yes' loop
  v_snow:=case v_s.activity_type when 'snowman' then 50 when 'santa_boss' then 300 else 0 end;
  v_candy:=case v_s.activity_type when 'snowman' then 10 when 'santa_boss' then 75 else 0 end;
  if v_s.activity_type='snowman' and random()<0.05 then v_snow:=v_snow+50; v_candy:=v_candy+25; end if;
  if v_s.activity_type='santa_boss' and random()<0.20 then v_snow:=v_snow+100; end if;
  if v_s.activity_type='santa_boss' and random()<0.10 then v_candy:=v_candy+50; end if;
  insert into public.winter_fest_claims(user_id,claim_type,claim_key,snowflakes,candy_canes)
  values(v_user.user_id,'activity',v_s.activity_type||':'||v_s.session_date::text||':'||p_session_id::text,v_snow,v_candy)
  on conflict do nothing returning id into v_claim_id;
  if v_claim_id is null then continue; end if;
  insert into public.winter_fest_wallets(user_id,snowflakes,candy_canes) values(v_user.user_id,0,0) on conflict(user_id) do nothing;
  update public.winter_fest_wallets set snowflakes=snowflakes+v_snow,candy_canes=candy_canes+v_candy,updated_at=now() where user_id=v_user.user_id;
  insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key)
  select 'winter_fest_2026',v_user.user_id,'snowflakes',v_snow,w.snowflakes,'activity_reward','activity',p_session_id::text,'activity:'||p_session_id||':'||v_user.user_id||':snow' from public.winter_fest_wallets w where w.user_id=v_user.user_id and v_snow>0;
  insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key)
  select 'winter_fest_2026',v_user.user_id,'candy_canes',v_candy,w.candy_canes,'activity_reward','activity',p_session_id::text,'activity:'||p_session_id||':'||v_user.user_id||':candy' from public.winter_fest_wallets w where w.user_id=v_user.user_id and v_candy>0;
  v_awarded:=v_awarded+1;
  v_claim_id:=null;
 end loop;
 update public.winter_fest_activity_sessions set status='resolved',result=jsonb_build_object('success',true,'votes',v_count,'participants_rewarded',v_awarded) where id=p_session_id;
 insert into public.winter_fest_audit_log(event_id,actor_id,action,entity_type,entity_id,details)
 values('winter_fest_2026',v_admin,'activity_resolved','activity',p_session_id::text,jsonb_build_object('votes',v_count,'rewarded',v_awarded));
 return jsonb_build_object('status','resolved','votes',v_count,'rewarded',v_awarded);
end $$;
revoke all on function public.winter_fest_open_activity(text,date,timestamptz,timestamptz) from public,anon;
revoke all on function public.winter_fest_cast_vote(uuid,text) from public,anon;
revoke all on function public.winter_fest_resolve_activity(uuid) from public,anon;
grant execute on function public.winter_fest_open_activity(text,date,timestamptz,timestamptz) to authenticated;
grant execute on function public.winter_fest_cast_vote(uuid,text) to authenticated;
grant execute on function public.winter_fest_resolve_activity(uuid) to authenticated;