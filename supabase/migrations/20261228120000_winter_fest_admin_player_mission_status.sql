create or replace function public.winter_fest_admin_get_player_mission_status(p_user_id uuid)
returns table(mission_id text, claim_key text)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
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
    select c.mission_id::text, null::text
    from public.winter_fest_mission_completions c
    where c.user_id = p_user_id
    union all
    select null::text, c.claim_key::text
    from public.winter_fest_claims c
    where c.user_id = p_user_id
      and c.claim_type in ('mission', 'mission_auto');
end;
$function$;

revoke all on function public.winter_fest_admin_get_player_mission_status(uuid) from public, anon;
grant execute on function public.winter_fest_admin_get_player_mission_status(uuid) to authenticated;
notify pgrst, 'reload schema';
