create table if not exists public.winter_fest_quiz_reset_archive (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references public.winter_fest_events(id) on delete cascade,
  country_id uuid not null references public.countries(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  session_date date not null,
  archived_sessions jsonb not null default '[]'::jsonb,
  reset_count integer not null default 0,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index if not exists winter_fest_quiz_reset_archive_country_idx
  on public.winter_fest_quiz_reset_archive(country_id, created_at desc)
  where undone_at is null;
alter table public.winter_fest_quiz_reset_archive enable row level security;
revoke all on public.winter_fest_quiz_reset_archive from public, anon, authenticated;

create or replace function public.winter_fest_admin_reset_country_quiz(p_country_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  admin_id uuid := auth.uid();
  day_key date := (now() at time zone 'Europe/Warsaw')::date;
  reset_total integer := 0;
  target_country_name text;
  archived jsonb := '[]'::jsonb;
  archive_id uuid;
begin
  if admin_id is null or not exists (select 1 from public.user_roles where user_id=admin_id and role in ('ADMIN','MAIN_ADMIN')) then
    raise exception 'Brak uprawnień administratora';
  end if;
  if p_country_id is null then raise exception 'Wybierz kraj'; end if;
  select name into target_country_name from public.countries where id=p_country_id;
  if target_country_name is null then raise exception 'Nie znaleziono kraju'; end if;

  select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb)
    into archived
  from public.winter_fest_quiz_sessions s
  join public.profiles p on p.id=s.user_id
  where p.country_id=p_country_id
    and s.event_id='winter_fest_2026' and s.session_date=day_key;

  reset_total := jsonb_array_length(archived);
  insert into public.winter_fest_quiz_reset_archive(event_id,country_id,actor_id,session_date,archived_sessions,reset_count)
  values('winter_fest_2026',p_country_id,admin_id,day_key,archived,reset_total)
  returning id into archive_id;

  delete from public.winter_fest_quiz_sessions s using public.profiles p
  where s.user_id=p.id and p.country_id=p_country_id
    and s.event_id='winter_fest_2026' and s.session_date=day_key;

  insert into public.winter_fest_audit_log(event_id,actor_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',admin_id,'country_quiz_reset','country',p_country_id::text,
    jsonb_build_object('country_name',target_country_name,'reset_count',reset_total,'session_date',day_key,'archive_id',archive_id));
  insert into public.app_update_log(source,actor_id,actor_label,summary,details)
  values('admin',admin_id,'Administrator','Zresetowano quiz Winter Fest dla kraju',
    jsonb_build_object('country_id',p_country_id,'country_name',target_country_name,'reset_count',reset_total,'session_date',day_key,'archive_id',archive_id));
  return jsonb_build_object('status','reset','country_name',target_country_name,'reset_count',reset_total,'archive_id',archive_id);
end;
$$;

create or replace function public.winter_fest_admin_undo_country_quiz_reset(p_country_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  admin_id uuid := auth.uid();
  reset_batch public.winter_fest_quiz_reset_archive%rowtype;
  restored integer := 0;
  target_country_name text;
begin
  if admin_id is null or not exists (select 1 from public.user_roles where user_id=admin_id and role in ('ADMIN','MAIN_ADMIN')) then
    raise exception 'Brak uprawnień administratora';
  end if;
  if p_country_id is null then raise exception 'Wybierz kraj'; end if;
  select name into target_country_name from public.countries where id=p_country_id;
  if target_country_name is null then raise exception 'Nie znaleziono kraju'; end if;

  select * into reset_batch
  from public.winter_fest_quiz_reset_archive
  where country_id=p_country_id and event_id='winter_fest_2026' and undone_at is null
  order by created_at desc
  limit 1
  for update;
  if not found then raise exception 'Brak resetu quizu, który można cofnąć dla tego kraju'; end if;

  if jsonb_array_length(reset_batch.archived_sessions)>0 then
    insert into public.winter_fest_quiz_sessions(
      id,event_id,user_id,session_date,question_ids,started_at,expires_at,submitted_at,score
    )
    select restored_rows.id,restored_rows.event_id,restored_rows.user_id,restored_rows.session_date,
      restored_rows.question_ids,restored_rows.started_at,restored_rows.expires_at,
      restored_rows.submitted_at,restored_rows.score
    from jsonb_populate_recordset(null::public.winter_fest_quiz_sessions,reset_batch.archived_sessions) as restored_rows;
    get diagnostics restored = row_count;
  end if;

  update public.winter_fest_quiz_reset_archive set undone_at=now() where id=reset_batch.id;
  insert into public.winter_fest_audit_log(event_id,actor_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',admin_id,'country_quiz_reset_undone','country',p_country_id::text,
    jsonb_build_object('country_name',target_country_name,'restored_count',restored,'archive_id',reset_batch.id));
  insert into public.app_update_log(source,actor_id,actor_label,summary,details)
  values('admin',admin_id,'Administrator','Cofnięto reset quizu Winter Fest dla kraju',
    jsonb_build_object('country_id',p_country_id,'country_name',target_country_name,'restored_count',restored,'archive_id',reset_batch.id));
  return jsonb_build_object('status','undone','country_name',target_country_name,'restored_count',restored);
end;
$$;

create or replace function public.winter_fest_admin_delete_quiz_question(p_question_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  admin_id uuid := auth.uid();
  question_text text;
begin
  if admin_id is null or not exists (select 1 from public.user_roles where user_id=admin_id and role in ('ADMIN','MAIN_ADMIN')) then
    raise exception 'Brak uprawnień administratora';
  end if;
  if p_question_id is null then raise exception 'Wybierz pytanie'; end if;
  if exists (
    select 1 from public.winter_fest_quiz_sessions s
    where p_question_id=any(s.question_ids) and s.submitted_at is null and s.expires_at>now()
  ) then
    raise exception 'Nie można usunąć pytania używanego w aktywnym quizie. Spróbuj ponownie po jego zakończeniu.';
  end if;
  delete from public.winter_fest_quiz_questions
  where id=p_question_id and event_id='winter_fest_2026'
  returning question into question_text;
  if not found then raise exception 'Nie znaleziono pytania'; end if;

  insert into public.winter_fest_audit_log(event_id,actor_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',admin_id,'quiz_question_deleted','quiz_question',p_question_id::text,
    jsonb_build_object('question',question_text));
  return jsonb_build_object('status','deleted','question',question_text);
end;
$$;

revoke all on function public.winter_fest_admin_reset_country_quiz(uuid) from public, anon;
revoke all on function public.winter_fest_admin_undo_country_quiz_reset(uuid) from public, anon;
revoke all on function public.winter_fest_admin_delete_quiz_question(uuid) from public, anon;
grant execute on function public.winter_fest_admin_reset_country_quiz(uuid) to authenticated;
grant execute on function public.winter_fest_admin_undo_country_quiz_reset(uuid) to authenticated;
grant execute on function public.winter_fest_admin_delete_quiz_question(uuid) to authenticated;
