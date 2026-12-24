create or replace function public.winter_fest_admin_reset_country_quiz(p_country_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  admin_id uuid := auth.uid();
  day_key date := (now() at time zone 'Europe/Warsaw')::date;
  reset_total integer := 0;
  target_country_name text;
begin
  if admin_id is null or not exists (select 1 from public.user_roles where user_id=admin_id and role in ('ADMIN','MAIN_ADMIN')) then
    raise exception 'Brak uprawnień administratora';
  end if;
  if p_country_id is null then raise exception 'Wybierz kraj'; end if;
  select name into target_country_name from public.countries where id=p_country_id;
  if target_country_name is null then raise exception 'Nie znaleziono kraju'; end if;

  delete from public.winter_fest_quiz_sessions s using public.profiles p
  where s.user_id=p.id and p.country_id=p_country_id
    and s.event_id='winter_fest_2026' and s.session_date=day_key;
  get diagnostics reset_total = row_count;

  insert into public.winter_fest_audit_log(event_id,actor_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',admin_id,'country_quiz_reset','country',p_country_id::text,
    jsonb_build_object('country_name',target_country_name,'reset_count',reset_total,'session_date',day_key));
  insert into public.app_update_log(source,actor_id,actor_label,summary,details)
  values('admin',admin_id,'Administrator','Zresetowano quiz Winter Fest dla kraju',
    jsonb_build_object('country_id',p_country_id,'country_name',target_country_name,'reset_count',reset_total,'session_date',day_key));
  return jsonb_build_object('status','reset','country_name',target_country_name,'reset_count',reset_total);
end;
$$;
revoke all on function public.winter_fest_admin_reset_country_quiz(uuid) from public;
grant execute on function public.winter_fest_admin_reset_country_quiz(uuid) to authenticated;
