create table if not exists public.winter_fest_quiz_questions (
 id uuid primary key default gen_random_uuid(), event_id text not null references public.winter_fest_events(id) on delete cascade,
 question text not null check(length(trim(question)) between 5 and 500),
 options jsonb not null check(jsonb_typeof(options)='array' and jsonb_array_length(options)=4),
 correct_option smallint not null check(correct_option between 0 and 3), active boolean not null default true,
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.winter_fest_quiz_sessions (
 id uuid primary key default gen_random_uuid(), event_id text not null references public.winter_fest_events(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, session_date date not null, question_ids uuid[] not null,
 started_at timestamptz not null default now(), expires_at timestamptz not null, submitted_at timestamptz, score smallint,
 unique(event_id,user_id,session_date)
);
alter table public.winter_fest_quiz_questions enable row level security;
alter table public.winter_fest_quiz_sessions enable row level security;
drop policy if exists winter_fest_quiz_questions_admin_read on public.winter_fest_quiz_questions;
create policy winter_fest_quiz_questions_admin_read on public.winter_fest_quiz_questions for select to authenticated using (exists(select 1 from public.user_roles ur where ur.user_id=auth.uid() and ur.role in ('ADMIN','MAIN_ADMIN')));
drop policy if exists winter_fest_quiz_sessions_owner_read on public.winter_fest_quiz_sessions;
create policy winter_fest_quiz_sessions_owner_read on public.winter_fest_quiz_sessions for select to authenticated using(user_id=auth.uid());
revoke all on public.winter_fest_quiz_questions,public.winter_fest_quiz_sessions from anon,authenticated;
grant select on public.winter_fest_quiz_questions,public.winter_fest_quiz_sessions to authenticated;

create or replace function public.winter_fest_admin_save_quiz_question(p_id uuid,p_question text,p_options jsonb,p_correct_option smallint,p_active boolean default true)
returns uuid language plpgsql security definer set search_path='public','auth' as $$
declare u uuid:=auth.uid(); result_id uuid;
begin
 if u is null or not exists(select 1 from public.user_roles where user_id=u and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień'; end if;
 if length(trim(p_question)) not between 5 and 500 or jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options)<>4 or p_correct_option not between 0 and 3 then raise exception 'Nieprawidłowe pytanie lub odpowiedzi'; end if;
 if exists(select 1 from jsonb_array_elements_text(p_options) as opt(value) where length(trim(value))=0) then raise exception 'Każda odpowiedź musi mieć treść'; end if;
 if p_id is null then
  insert into public.winter_fest_quiz_questions(event_id,question,options,correct_option,active,created_by) values('winter_fest_2026',trim(p_question),p_options,p_correct_option,coalesce(p_active,true),u) returning id into result_id;
 else
  update public.winter_fest_quiz_questions set question=trim(p_question),options=p_options,correct_option=p_correct_option,active=coalesce(p_active,true),updated_at=now() where id=p_id and event_id='winter_fest_2026' returning id into result_id;
  if result_id is null then raise exception 'Nie znaleziono pytania'; end if;
 end if;
 return result_id;
end $$;
create or replace function public.winter_fest_start_country_quiz()
returns jsonb language plpgsql security definer set search_path='public','auth' as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'Europe/Warsaw')::date; sid uuid; qids uuid[]; result jsonb;
begin
 if u is null then raise exception 'Wymagane logowanie'; end if;
 select id,question_ids into sid,qids from public.winter_fest_quiz_sessions where event_id='winter_fest_2026' and user_id=u and session_date=d;
 if sid is not null then
  if exists(select 1 from public.winter_fest_quiz_sessions where id=sid and submitted_at is not null) then raise exception 'Dzisiejszy quiz został już ukończony'; end if;
  if exists(select 1 from public.winter_fest_quiz_sessions where id=sid and expires_at<now()) then raise exception 'Czas na dzisiejszy quiz minął'; end if;
 else
  select array_agg(id) into qids from (select id from public.winter_fest_quiz_questions where event_id='winter_fest_2026' and active order by random() limit 5) x;
  if coalesce(array_length(qids,1),0)<5 then raise exception 'Administrator musi dodać co najmniej 5 aktywnych pytań'; end if;
  insert into public.winter_fest_quiz_sessions(event_id,user_id,session_date,question_ids,expires_at) values('winter_fest_2026',u,d,qids,now()+interval '1 minute') returning id into sid;
 end if;
 select jsonb_agg(jsonb_build_object('id',q.id,'question',q.question,'options',q.options) order by x.ord) into result
 from unnest(qids) with ordinality x(id,ord) join public.winter_fest_quiz_questions q on q.id=x.id;
 return jsonb_build_object('session_id',sid,'expires_at',(select expires_at from public.winter_fest_quiz_sessions where id=sid),'questions',result);
end $$;
create or replace function public.winter_fest_submit_country_quiz(p_session_id uuid,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path='public','auth' as $$
declare u uuid:=auth.uid(); s public.winter_fest_quiz_sessions%rowtype; correct_count integer;
begin
 if u is null then raise exception 'Wymagane logowanie'; end if;
 select * into s from public.winter_fest_quiz_sessions where id=p_session_id and user_id=u for update;
 if not found then raise exception 'Nie znaleziono quizu'; end if;
 if s.submitted_at is not null then raise exception 'Quiz został już wysłany'; end if;
 if now()>s.expires_at then raise exception 'Minęła minuta na rozwiązanie quizu'; end if;
 if jsonb_typeof(p_answers)<>'array' or jsonb_array_length(p_answers)<>5 then raise exception 'Odpowiedz na wszystkie 5 pytań'; end if;
 select count(*) filter(where (a.value->>'answer')::int=q.correct_option) into correct_count
 from jsonb_array_elements(p_answers) a(value) join public.winter_fest_quiz_questions q on q.id=(a.value->>'question_id')::uuid and q.id=any(s.question_ids);
 if (select count(distinct value->>'question_id') from jsonb_array_elements(p_answers))<>5 or correct_count is null then raise exception 'Nieprawidłowe odpowiedzi'; end if;
 update public.winter_fest_quiz_sessions set submitted_at=now(),score=correct_count where id=s.id;
 if correct_count=5 then
  insert into public.winter_fest_mission_completions(user_id,mission_id,completion_key) values(u,'permanent_country_quiz','permanent_country_quiz:'||(now() at time zone 'Europe/Warsaw')::date) on conflict do nothing;
 end if;
 return jsonb_build_object('score',correct_count,'total',5,'passed',correct_count=5);
end $$;
create or replace function public.winter_fest_check_all_regions_named()
returns trigger language plpgsql security definer set search_path='public' as $$
declare c uuid;
begin
 c:=coalesce(new.country_id,old.country_id);
 if c is not null and exists(select 1 from public.regions where country_id=c)
 and not exists(select 1 from public.regions where country_id=c and name ~* '^Region[[:space:]]+[0-9]+$') then
  insert into public.winter_fest_mission_completions(user_id,mission_id,completion_key)
  select p.id,'daily_regions','daily_regions:'||(now() at time zone 'Europe/Warsaw')::date from public.profiles p where p.country_id=c
  on conflict do nothing;
 end if;
 return coalesce(new,old);
end $$;
drop trigger if exists winter_fest_regions_named on public.regions;
create trigger winter_fest_regions_named after update of name on public.regions for each row execute function public.winter_fest_check_all_regions_named();
revoke all on function public.winter_fest_admin_save_quiz_question(uuid,text,jsonb,smallint,boolean) from public,anon;
revoke all on function public.winter_fest_start_country_quiz() from public,anon;
revoke all on function public.winter_fest_submit_country_quiz(uuid,jsonb) from public,anon;
grant execute on function public.winter_fest_admin_save_quiz_question(uuid,text,jsonb,smallint,boolean) to authenticated;
grant execute on function public.winter_fest_start_country_quiz() to authenticated;
grant execute on function public.winter_fest_submit_country_quiz(uuid,jsonb) to authenticated;