alter table public.winter_fest_missions
  add column if not exists available_on date;

drop function if exists public.winter_fest_admin_save_mission(text,text,text,text,text,integer,integer,boolean);
create function public.winter_fest_admin_save_mission(
  p_id text, p_title text, p_description text, p_mission_type text,
  p_verification text, p_snowflakes_reward integer, p_candy_reward integer,
  p_active boolean, p_available_on date default null
)
returns jsonb language plpgsql security definer
set search_path to 'public','auth'
as $function$
declare admin_id uuid := auth.uid(); existed boolean;
begin
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if admin_id is null or not exists (select 1 from public.user_roles where user_id=admin_id and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień administratora'; end if;
  if p_id is null or p_id !~ '^[a-z0-9][a-z0-9_-]{1,63}$' then raise exception 'Nieprawidłowy identyfikator misji'; end if;
  if nullif(trim(p_title),'') is null or length(p_title)>120 then raise exception 'Nazwa misji jest wymagana (maks. 120 znaków)'; end if;
  if length(coalesce(p_description,''))>1000 then raise exception 'Opis może mieć maksymalnie 1000 znaków'; end if;
  if p_mission_type not in ('daily','permanent') then raise exception 'Nieprawidłowy typ misji'; end if;
  if p_verification not in ('automatic','admin') then raise exception 'Nieprawidłowy sposób weryfikacji'; end if;
  if p_snowflakes_reward<0 or p_candy_reward<0 or p_snowflakes_reward>1000000 or p_candy_reward>1000000 then raise exception 'Nieprawidłowa wysokość nagrody'; end if;
  select exists(select 1 from public.winter_fest_missions where id=p_id) into existed;
  insert into public.winter_fest_missions(id,title,description,mission_type,verification,snowflakes_reward,candy_reward,active,available_on)
  values(p_id,trim(p_title),coalesce(p_description,''),p_mission_type,p_verification,p_snowflakes_reward,p_candy_reward,coalesce(p_active,true),p_available_on)
  on conflict(id) do update set title=excluded.title,description=excluded.description,mission_type=excluded.mission_type,verification=excluded.verification,snowflakes_reward=excluded.snowflakes_reward,candy_reward=excluded.candy_reward,active=excluded.active,available_on=excluded.available_on;
  insert into public.app_update_log(source,actor_id,actor_label,summary,details)
  values('admin',admin_id,'Administrator',case when existed then 'Zmieniono misję Winter Fest' else 'Dodano misję Winter Fest' end,
    jsonb_build_object('mission_id',p_id,'title',trim(p_title),'mission_type',p_mission_type,'verification',p_verification,'snowflakes_reward',p_snowflakes_reward,'candy_reward',p_candy_reward,'active',p_active,'available_on',p_available_on));
  return jsonb_build_object('status','saved','id',p_id,'created',not existed,'available_on',p_available_on);
end;$function$;

create or replace function public.winter_fest_get_daily_mission()
returns setof public.winter_fest_missions language plpgsql security definer set search_path to ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_day date:=(now() at time zone 'Europe/Warsaw')::date;
  v_mission public.winter_fest_missions%rowtype;
begin
  if v_user is null then raise exception 'Zaloguj się'; end if;
  if not public.winter_fest_access_allowed() or v_day>date '2026-12-31' then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
  insert into public.winter_fest_mission_assignments(user_id,mission_id,assigned_on)
    select v_user,m.id,v_day from public.winter_fest_missions m where m.active and m.available_on=v_day
    on conflict(user_id,mission_id) do nothing;
  if not exists(select 1 from public.winter_fest_mission_assignments where user_id=v_user and assigned_on=v_day) then
    select m.* into v_mission from public.winter_fest_missions m
    where m.active and m.mission_type='daily' and m.available_on is null
      and (m.id<>'daily_wishes' or v_day=date '2026-12-24')
      and not exists(select 1 from public.winter_fest_mission_assignments a where a.user_id=v_user and a.mission_id=m.id)
      and not exists(select 1 from public.winter_fest_mission_completions c where c.user_id=v_user and c.mission_id=m.id)
      and not exists(select 1 from public.winter_fest_claims c where c.user_id=v_user and c.claim_type in ('mission','mission_auto') and (c.claim_key=m.id or c.claim_key like m.id||':%'))
      and not exists(select 1 from public.winter_fest_mission_submissions s where s.user_id=v_user and s.mission_id=m.id)
    order by case when m.id='daily_wishes' then 0 else 1 end,md5(v_user::text||v_day::text||m.id) limit 1;
    if found then insert into public.winter_fest_mission_assignments(user_id,mission_id,assigned_on) values(v_user,v_mission.id,v_day) on conflict(user_id,mission_id) do nothing; end if;
  end if;
  return query select m.* from public.winter_fest_mission_assignments a join public.winter_fest_missions m on m.id=a.mission_id
    where a.user_id=v_user and a.assigned_on<=v_day and m.active and (m.available_on is null or m.available_on=v_day)
      and (m.id<>'daily_wishes' or v_day=date '2026-12-24')
      and not exists(select 1 from public.winter_fest_claims c where c.user_id=v_user and c.claim_type in ('mission','mission_auto') and (c.claim_key=m.id or c.claim_key like m.id||':%'))
    order by a.assigned_on,a.created_at;
end;$function$;

create or replace function public.winter_fest_admin_get_player_daily_missions(p_user_id uuid)
returns setof public.winter_fest_missions language plpgsql security definer set search_path to ''
as $function$
declare v_admin uuid:=auth.uid(); v_day date:=(now() at time zone 'Europe/Warsaw')::date;
begin
  if v_admin is null or not exists(select 1 from public.user_roles where user_id=v_admin and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień administratora'; end if;
  if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Gracz nie istnieje'; end if;
  insert into public.winter_fest_mission_assignments(user_id,mission_id,assigned_on)
    select p_user_id,m.id,v_day from public.winter_fest_missions m where m.active and m.available_on=v_day
    on conflict(user_id,mission_id) do nothing;
  return query select m.* from public.winter_fest_mission_assignments a join public.winter_fest_missions m on m.id=a.mission_id
    where a.user_id=p_user_id and a.assigned_on<=v_day and m.active and (m.available_on is null or m.available_on=v_day)
      and (m.id<>'daily_wishes' or v_day=date '2026-12-24') order by a.assigned_on,a.created_at;
end;$function$;

notify pgrst,'reload schema';
