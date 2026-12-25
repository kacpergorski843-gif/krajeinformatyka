-- Daily missions carry over until completed; each new day adds one new random mission.
alter table public.winter_fest_mission_assignments
  drop constraint if exists winter_fest_mission_assignments_user_day_key;

create or replace function public.winter_fest_get_daily_mission()
returns setof public.winter_fest_missions
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
  v_mission public.winter_fest_missions%rowtype;
begin
  if v_user is null then raise exception 'Zaloguj się'; end if;
  if not public.winter_fest_access_allowed() or v_day > date '2026-12-31' then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  if not exists (
    select 1 from public.winter_fest_mission_assignments
    where user_id = v_user and assigned_on = v_day
  ) then
    select m.* into v_mission
    from public.winter_fest_missions m
    where m.active and m.mission_type = 'daily'
      and (m.id <> 'daily_wishes' or v_day = date '2026-12-24')
      and not exists (select 1 from public.winter_fest_mission_assignments a where a.user_id = v_user and a.mission_id = m.id)
      and not exists (select 1 from public.winter_fest_mission_completions c where c.user_id = v_user and c.mission_id = m.id)
      and not exists (
        select 1 from public.winter_fest_claims c
        where c.user_id = v_user and c.claim_type in ('mission', 'mission_auto')
          and (c.claim_key = m.id or c.claim_key like m.id || ':%')
      )
      and not exists (select 1 from public.winter_fest_mission_submissions s where s.user_id = v_user and s.mission_id = m.id)
    order by case when m.id = 'daily_wishes' then 0 else 1 end, md5(v_user::text || v_day::text || m.id)
    limit 1;

    if found then
      insert into public.winter_fest_mission_assignments(user_id, mission_id, assigned_on)
      values (v_user, v_mission.id, v_day);
    end if;
  end if;

  return query
    select m.*
    from public.winter_fest_mission_assignments a
    join public.winter_fest_missions m on m.id = a.mission_id
    where a.user_id = v_user and a.assigned_on <= v_day and m.active
      and (m.id <> 'daily_wishes' or v_day = date '2026-12-24')
      and not exists (select 1 from public.winter_fest_mission_completions c where c.user_id = v_user and c.mission_id = m.id)
      and not exists (
        select 1 from public.winter_fest_claims c
        where c.user_id = v_user and c.claim_type in ('mission', 'mission_auto')
          and (c.claim_key = m.id or c.claim_key like m.id || ':%')
      )
    order by a.assigned_on, a.created_at;
end;
$$;
revoke all on function public.winter_fest_get_daily_mission() from public, anon;
grant execute on function public.winter_fest_get_daily_mission() to authenticated;

create or replace function public.winter_fest_submit_mission(p_mission_id text, p_proof text default '')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_mission public.winter_fest_missions%rowtype;
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
  v_submission uuid;
begin
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if v_user is null then raise exception 'Zaloguj się'; end if;
  select * into v_mission from public.winter_fest_missions where id = p_mission_id and active;
  if not found then raise exception 'Nie znaleziono aktywnej misji'; end if;
  if v_mission.id = 'daily_wishes' and v_day <> date '2026-12-24' then
    raise exception 'Misja Wyślij życzenia jest dostępna tylko 24 grudnia';
  end if;
  if v_mission.mission_type = 'daily' and v_day > date '2026-12-31' then raise exception 'Event zakończony'; end if;
  if v_mission.mission_type = 'daily' and not exists (
    select 1 from public.winter_fest_mission_assignments
    where user_id = v_user and mission_id = v_mission.id and assigned_on <= v_day
  ) then raise exception 'Ta misja nie jest przypisana do Ciebie'; end if;
  if exists (select 1 from public.winter_fest_mission_submissions where user_id = v_user and mission_id = v_mission.id)
    or exists (select 1 from public.winter_fest_mission_completions where user_id = v_user and mission_id = v_mission.id)
    or exists (
      select 1 from public.winter_fest_claims where user_id = v_user and claim_type in ('mission', 'mission_auto')
        and (claim_key = v_mission.id or claim_key like v_mission.id || ':%')
    ) then raise exception 'Ta misja była już wcześniej zgłoszona lub ukończona'; end if;
  if v_mission.verification = 'automatic' then raise exception 'Ta misja jest weryfikowana automatycznie'; end if;
  if length(trim(coalesce(p_proof, ''))) < 3 then raise exception 'Dodaj krótki opis lub dowód wykonania'; end if;
  insert into public.winter_fest_mission_submissions(user_id, mission_id, mission_date, proof)
  values (v_user, v_mission.id, case when v_mission.mission_type = 'daily' then v_day else null end, trim(p_proof))
  returning id into v_submission;
  return v_submission;
exception when unique_violation then raise exception 'Zgłoszenie tej misji już istnieje';
end;
$$;
revoke all on function public.winter_fest_submit_mission(text, text) from public, anon;
grant execute on function public.winter_fest_submit_mission(text, text) to authenticated;

create or replace function public.winter_fest_admin_complete_mission(p_user_id uuid, p_mission_id text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_mission public.winter_fest_missions%rowtype;
  v_key text;
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
begin
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if v_admin is null or not exists (
    select 1 from public.user_roles where user_id = v_admin and role in ('ADMIN', 'MAIN_ADMIN')
  ) then raise exception 'Brak uprawnień administratora'; end if;
  if p_user_id is null then raise exception 'Wybierz gracza'; end if;
  select * into v_mission from public.winter_fest_missions where id = p_mission_id and active = true;
  if not found then raise exception 'Misja nie istnieje lub jest nieaktywna'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'Gracz nie istnieje'; end if;
  if v_mission.id = 'daily_wishes' and v_day <> date '2026-12-24' then
    raise exception 'Misja Wyślij życzenia jest dostępna tylko 24 grudnia';
  end if;
  v_key := case when v_mission.mission_type = 'daily' or v_mission.id = 'permanent_country_quiz'
    then v_mission.id || ':' || v_day::text else v_mission.id end;

  if (v_mission.mission_type = 'daily' and not exists (
    select 1 from public.winter_fest_mission_assignments
    where user_id = p_user_id and mission_id = v_mission.id and assigned_on <= v_day
  )) or exists (
    select 1 from public.winter_fest_mission_completions where user_id = p_user_id and mission_id = v_mission.id
  ) or exists (
    select 1 from public.winter_fest_claims
    where user_id = p_user_id and claim_type in ('mission', 'mission_auto')
      and (claim_key = v_mission.id or claim_key like v_mission.id || ':%')
  ) then raise exception 'Ten gracz nie ma tej misji lub wykonał ją już wcześniej'; end if;

  insert into public.winter_fest_mission_completions(user_id, mission_id, completion_key)
  values (p_user_id, v_mission.id, v_key) on conflict do nothing;
  if not found then raise exception 'Ta misja jest już zatwierdzona'; end if;
  return jsonb_build_object('status', 'approved', 'completion_key', v_key);
end;
$$;
revoke all on function public.winter_fest_admin_complete_mission(uuid, text) from public, anon;
grant execute on function public.winter_fest_admin_complete_mission(uuid, text) to authenticated;

notify pgrst, 'reload schema';