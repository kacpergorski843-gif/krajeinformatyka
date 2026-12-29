create or replace function public.winter_fest_admin_undo_mission(p_user_id uuid, p_mission_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_mission public.winter_fest_missions%rowtype;
  v_completion_key text;
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
begin
  if not public.winter_fest_access_allowed() then
    raise exception 'Winter Fest został zakończony';
  end if;
  if v_admin is null or not exists (
    select 1 from public.user_roles
    where user_id = v_admin and role in ('ADMIN', 'MAIN_ADMIN')
  ) then
    raise exception 'Brak uprawnień administratora';
  end if;
  if p_user_id is null or p_mission_id is null then
    raise exception 'Wybierz gracza i misję';
  end if;

  select * into v_mission
  from public.winter_fest_missions
  where id = p_mission_id;
  if not found then raise exception 'Misja nie istnieje'; end if;

  v_completion_key := case
    when v_mission.mission_type = 'daily' or v_mission.id = 'permanent_country_quiz'
      then v_mission.id || ':' || v_day::text
    else v_mission.id
  end;

  if not exists (
    select 1
    from public.winter_fest_mission_completions
    where user_id = p_user_id
      and mission_id = p_mission_id
      and completion_key = v_completion_key
  ) then
    raise exception 'Ta misja nie jest ukończona dzisiaj';
  end if;

  if exists (
    select 1 from public.winter_fest_claims c
    where c.user_id = p_user_id
      and c.claim_type in ('mission', 'mission_auto')
      and c.claim_key = v_completion_key
  ) then
    raise exception 'Nie można cofnąć ukończonej misji po odebraniu nagrody';
  end if;

  delete from public.winter_fest_mission_completions
  where user_id = p_user_id
    and mission_id = p_mission_id
    and completion_key = v_completion_key;

  if v_mission.mission_type = 'daily' or v_mission.id = 'permanent_country_quiz' then
    delete from public.winter_fest_mission_submissions
    where user_id = p_user_id
      and mission_id = p_mission_id
      and mission_date = v_day;
  else
    delete from public.winter_fest_mission_submissions
    where user_id = p_user_id
      and mission_id = p_mission_id;
  end if;

  insert into public.winter_fest_audit_log(event_id, actor_id, target_user_id, action, entity_type, entity_id, details)
  values (
    'winter_fest_2026', v_admin, p_user_id, 'mission_completion_undone', 'mission', p_mission_id,
    jsonb_build_object('mission_title', v_mission.title, 'completion_key', v_completion_key)
  );

  return jsonb_build_object('status', 'undone', 'completion_key', v_completion_key);
end;
$function$;