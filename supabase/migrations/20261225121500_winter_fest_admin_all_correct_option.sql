alter table public.winter_fest_quiz_questions
  drop constraint winter_fest_quiz_questions_correct_option_check;
alter table public.winter_fest_quiz_questions
  add constraint winter_fest_quiz_questions_correct_option_check
  check (correct_option = -1 or (correct_option >= 0 and correct_option < jsonb_array_length(options)));

create or replace function public.winter_fest_admin_save_quiz_question(p_id uuid,p_question text,p_options jsonb,p_correct_option smallint,p_active boolean default true)
returns uuid language plpgsql security definer set search_path='public','auth' as $$
declare u uuid:=auth.uid(); result_id uuid;
begin
 if u is null or not exists(select 1 from public.user_roles where user_id=u and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień'; end if;
 if length(trim(p_question)) not between 5 and 500 or jsonb_typeof(p_options)<>'array' or jsonb_array_length(p_options) not between 2 and 4 or (p_correct_option <> -1 and (p_correct_option < 0 or p_correct_option >= jsonb_array_length(p_options))) then raise exception 'Nieprawidłowe pytanie lub odpowiedzi'; end if;
 if exists(select 1 from jsonb_array_elements_text(p_options) as opt(value) where length(trim(value))=0) then raise exception 'Każda odpowiedź musi mieć treść'; end if;
 if p_id is null then
  insert into public.winter_fest_quiz_questions(event_id,question,options,correct_option,active,created_by) values('winter_fest_2026',trim(p_question),p_options,p_correct_option,coalesce(p_active,true),u) returning id into result_id;
 else
  update public.winter_fest_quiz_questions set question=trim(p_question),options=p_options,correct_option=p_correct_option,active=coalesce(p_active,true),updated_at=now() where id=p_id and event_id='winter_fest_2026' returning id into result_id;
  if result_id is null then raise exception 'Nie znaleziono pytania'; end if;
 end if;
 return result_id;
end $$;

create or replace function public.winter_fest_check_country_quiz_answer(p_session_id uuid,p_question_id uuid,p_answer integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_user_id uuid:=auth.uid(); v_session public.winter_fest_quiz_sessions%rowtype; v_correct_option smallint; v_option_count integer;
begin
 if v_user_id is null then raise exception 'Wymagane logowanie'; end if;
 select * into v_session from public.winter_fest_quiz_sessions where id=p_session_id and user_id=v_user_id for update;
 if not found then raise exception 'Nie znaleziono quizu'; end if;
 if v_session.submitted_at is not null then raise exception 'Quiz został już wysłany'; end if;
 if now()>v_session.expires_at then raise exception 'Minął czas na rozwiązanie quizu'; end if;
 if not (p_question_id=any(v_session.question_ids)) then raise exception 'Pytanie nie należy do tego quizu'; end if;
 select correct_option,jsonb_array_length(options) into v_correct_option,v_option_count from public.winter_fest_quiz_questions where id=p_question_id and event_id=v_session.event_id;
 if not found then raise exception 'Nie znaleziono pytania'; end if;
 if p_answer is null or p_answer<0 or p_answer>=v_option_count then raise exception 'Nieprawidłowa odpowiedź'; end if;
 return jsonb_build_object('correct_option',case when v_correct_option=-1 then p_answer else v_correct_option end,'is_correct',v_correct_option=-1 or p_answer=v_correct_option);
end $$;

create or replace function public.winter_fest_submit_country_quiz(p_session_id uuid,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path='public','auth' as $$
declare u uuid:=auth.uid(); s public.winter_fest_quiz_sessions%rowtype; correct_count integer; valid_count integer;
begin
 if u is null then raise exception 'Wymagane logowanie'; end if;
 select * into s from public.winter_fest_quiz_sessions where id=p_session_id and user_id=u for update;
 if not found then raise exception 'Nie znaleziono quizu'; end if;
 if s.submitted_at is not null then raise exception 'Quiz został już wysłany'; end if;
 if now()>s.expires_at then raise exception 'Minęła minuta na rozwiązanie quizu'; end if;
 if jsonb_typeof(p_answers)<>'array' or jsonb_array_length(p_answers)<>cardinality(s.question_ids) then raise exception 'Odpowiedz na wszystkie pytania'; end if;
 select count(*),count(*) filter(where q.correct_option=-1 or (a.value->>'answer')::integer=q.correct_option) into valid_count,correct_count
 from jsonb_array_elements(p_answers) a(value) join public.winter_fest_quiz_questions q on q.id=(a.value->>'question_id')::uuid and q.id=any(s.question_ids)
 where (a.value->>'answer') ~ '^[0-3]$' and (a.value->>'answer')::integer < jsonb_array_length(q.options);
 if valid_count<>cardinality(s.question_ids) or (select count(distinct value->>'question_id') from jsonb_array_elements(p_answers))<>cardinality(s.question_ids) then raise exception 'Nieprawidłowe odpowiedzi'; end if;
 update public.winter_fest_quiz_sessions set submitted_at=now(),score=correct_count where id=s.id;
 insert into public.winter_fest_mission_completions(user_id,mission_id,completion_key) values(u,'permanent_country_quiz','permanent_country_quiz:'||(now() at time zone 'Europe/Warsaw')::date) on conflict do nothing;
 return jsonb_build_object('score',correct_count,'total',cardinality(s.question_ids),'passed',correct_count=cardinality(s.question_ids));
end $$;

revoke all on function public.winter_fest_admin_save_quiz_question(uuid,text,jsonb,smallint,boolean) from public,anon;
grant execute on function public.winter_fest_admin_save_quiz_question(uuid,text,jsonb,smallint,boolean) to authenticated;
revoke all on function public.winter_fest_check_country_quiz_answer(uuid,uuid,integer) from public,anon;
grant execute on function public.winter_fest_check_country_quiz_answer(uuid,uuid,integer) to authenticated;
revoke all on function public.winter_fest_submit_country_quiz(uuid,jsonb) from public,anon;
grant execute on function public.winter_fest_submit_country_quiz(uuid,jsonb) to authenticated;
notify pgrst,'reload schema';