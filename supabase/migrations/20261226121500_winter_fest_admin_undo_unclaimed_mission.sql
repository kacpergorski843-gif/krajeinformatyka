create or replace function public.winter_fest_admin_get_player_daily_missions(p_user_id uuid)
returns setof public.winter_fest_missions
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
begin
  if v_admin is null or not exists (
    select 1 from public.user_roles where user_id = v_admin and role in ('ADMIN', 'MAIN_ADMIN')
  ) then raise exception 'Brak uprawnień administratora'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'Gracz nie istnieje'; end if;
  return query
    select m.* from public.winter_fest_mission_assignments a
    join public.winter_fest_missions m on m.id = a.mission_id
    where a.user_id = p_user_id and a.assigned_on <= v_day and m.active
      and (m.id <> 'daily_wishes' or v_day = date '2026-12-24')
    order by a.assigned_on, a.created_at;
end;
$function$;

create or replace function public.winter_fest_admin_undo_mission(p_user_id uuid, p_mission_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_completion_key text;
  v_mission_title text;
begin
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if v_admin is null or not exists (
    select 1 from public.user_roles where user_id = v_admin and role in ('ADMIN', 'MAIN_ADMIN')
  ) then raise exception 'Brak uprawnień administratora'; end if;
  if p_user_id is null or p_mission_id is null then raise exception 'Wybierz gracza i misję'; end if;

  select c.completion_key, m.title
    into v_completion_key, v_mission_title
  from public.winter_fest_mission_completions c
  join public.winter_fest_missions m on m.id = c.mission_id
  where c.user_id = p_user_id and c.mission_id = p_mission_id
  order by c.completed_at desc
  limit 1;

  if v_completion_key is null then raise exception 'Ta misja nie jest ukończona'; end if;

  if exists (
    select 1 from public.winter_fest_claims c
    where c.user_id = p_user_id
      and c.claim_type in ('mission', 'mission_auto')
      and c.claim_key = v_completion_key
  ) then raise exception 'Nie można cofnąć ukończonej misji po odebraniu nagrody'; end if;

  delete from public.winter_fest_mission_completions
  where user_id = p_user_id and mission_id = p_mission_id
    and completion_key = v_completion_key;

  delete from public.winter_fest_mission_submissions
  where user_id = p_user_id and mission_id = p_mission_id;

  insert into public.winter_fest_audit_log(event_id, actor_id, target_user_id, action, entity_type, entity_id, details)
  values (
    'winter_fest_2026', v_admin, p_user_id, 'mission_completion_undone', 'mission', p_mission_id,
    jsonb_build_object('mission_title', v_mission_title, 'completion_key', v_completion_key)
  );

  return jsonb_build_object('status', 'undone', 'completion_key', v_completion_key);
end;
$function$;

revoke execute on function public.winter_fest_admin_undo_mission(uuid, text) from public, anon;
grant execute on function public.winter_fest_admin_undo_mission(uuid, text) to authenticated;
