create or replace function public.winter_fest_check_country_quiz_answer(
  p_session_id uuid,
  p_question_id uuid,
  p_answer integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.winter_fest_quiz_sessions%rowtype;
  v_option_count integer;
begin
  if v_user_id is null then raise exception 'Wymagane logowanie'; end if;
  select * into v_session
    from public.winter_fest_quiz_sessions
   where id = p_session_id and user_id = v_user_id
   for update;
  if not found then raise exception 'Nie znaleziono quizu'; end if;
  if v_session.submitted_at is not null then raise exception 'Quiz został już wysłany'; end if;
  if now() > v_session.expires_at then raise exception 'Minął czas na rozwiązanie quizu'; end if;
  if not (p_question_id = any(v_session.question_ids)) then raise exception 'Pytanie nie należy do tego quizu'; end if;

  select jsonb_array_length(options) into v_option_count
    from public.winter_fest_quiz_questions
   where id = p_question_id and event_id = v_session.event_id;
  if not found then raise exception 'Nie znaleziono pytania'; end if;
  if p_answer is null or p_answer < 0 or p_answer >= v_option_count then raise exception 'Nieprawidłowa odpowiedź'; end if;

  return jsonb_build_object('correct_option', p_answer, 'is_correct', true);
end;
$$;

create or replace function public.winter_fest_submit_country_quiz(p_session_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth'
as $$
declare
  u uuid := auth.uid();
  s public.winter_fest_quiz_sessions%rowtype;
  v_valid_answers integer;
begin
  if u is null then raise exception 'Wymagane logowanie'; end if;
  select * into s
    from public.winter_fest_quiz_sessions
   where id = p_session_id and user_id = u
   for update;
  if not found then raise exception 'Nie znaleziono quizu'; end if;
  if s.submitted_at is not null then raise exception 'Quiz został już wysłany'; end if;
  if now() > s.expires_at then raise exception 'Minęła minuta na rozwiązanie quizu'; end if;
  if jsonb_typeof(p_answers) <> 'array'
     or jsonb_array_length(p_answers) <> cardinality(s.question_ids) then
    raise exception 'Odpowiedz na wszystkie pytania';
  end if;

  select count(*) into v_valid_answers
    from jsonb_array_elements(p_answers) a(value)
    join public.winter_fest_quiz_questions q
      on q.id = (a.value->>'question_id')::uuid
     and q.id = any(s.question_ids)
   where (a.value->>'answer') ~ '^[0-3]$'
     and (a.value->>'answer')::integer < jsonb_array_length(q.options);

  if v_valid_answers <> cardinality(s.question_ids)
     or (select count(distinct value->>'question_id')
           from jsonb_array_elements(p_answers)) <> cardinality(s.question_ids) then
    raise exception 'Nieprawidłowe odpowiedzi';
  end if;

  update public.winter_fest_quiz_sessions
     set submitted_at = now(), score = cardinality(s.question_ids)
   where id = s.id;

  insert into public.winter_fest_mission_completions(user_id, mission_id, completion_key)
  values (u, 'permanent_country_quiz',
          'permanent_country_quiz:' || (now() at time zone 'Europe/Warsaw')::date)
  on conflict do nothing;

  return jsonb_build_object('score', cardinality(s.question_ids),
                            'total', cardinality(s.question_ids), 'passed', true);
end;
$$;

revoke all on function public.winter_fest_check_country_quiz_answer(uuid, uuid, integer) from public, anon;
grant execute on function public.winter_fest_check_country_quiz_answer(uuid, uuid, integer) to authenticated;
revoke all on function public.winter_fest_submit_country_quiz(uuid, jsonb) from public, anon;
grant execute on function public.winter_fest_submit_country_quiz(uuid, jsonb) to authenticated;
