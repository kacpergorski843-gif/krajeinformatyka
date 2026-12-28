create or replace function public.winter_fest_admin_get_player_pending_missions(p_user_id uuid)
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
    select 1 from public.user_roles
    where user_id = v_admin and role in ('ADMIN', 'MAIN_ADMIN')
  ) then
    raise exception 'Brak uprawnień administratora';
  end if;

  if p_user_id is null or not exists (
    select 1 from public.profiles where id = p_user_id
  ) then
    raise exception 'Gracz nie istnieje';
  end if;

  return query
    select distinct m.*
    from public.winter_fest_missions m
    where m.active
      and (
        m.mission_type = 'permanent'
        or exists (
          select 1
          from public.winter_fest_mission_assignments a
          where a.user_id = p_user_id
            and a.mission_id = m.id
            and a.assigned_on <= v_day
        )
      )
      and (m.available_on is null or m.available_on = v_day or m.mission_type = 'permanent')
      and (m.id <> 'daily_wishes' or v_day = date '2026-12-24')
      and not exists (
        select 1
        from public.winter_fest_mission_completions c
        where c.user_id = p_user_id and c.mission_id = m.id
      )
      and not exists (
        select 1
        from public.winter_fest_claims c
        where c.user_id = p_user_id
          and c.claim_type in ('mission', 'mission_auto')
          and (c.claim_key = m.id or c.claim_key like m.id || ':%')
      )
    order by m.mission_type, m.id;
end;
$function$;

revoke all on function public.winter_fest_admin_get_player_pending_missions(uuid) from public, anon;
grant execute on function public.winter_fest_admin_get_player_pending_missions(uuid) to authenticated;
notify pgrst, 'reload schema';
