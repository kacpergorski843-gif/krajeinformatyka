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
  v_correct_option smallint;
begin
  if v_user_id is null then
    raise exception 'Wymagane logowanie';
  end if;

  select *
    into v_session
    from public.winter_fest_quiz_sessions
   where id = p_session_id
     and user_id = v_user_id
   for update;

  if not found then
    raise exception 'Nie znaleziono quizu';
  end if;
  if v_session.submitted_at is not null then
    raise exception 'Quiz został już wysłany';
  end if;
  if now() > v_session.expires_at then
    raise exception 'Minął czas na rozwiązanie quizu';
  end if;
  if not (p_question_id = any(v_session.question_ids)) then
    raise exception 'Pytanie nie należy do tego quizu';
  end if;
  if p_answer is null or p_answer < 0 or p_answer > 3 then
    raise exception 'Nieprawidłowa odpowiedź';
  end if;

  select correct_option
    into v_correct_option
    from public.winter_fest_quiz_questions
   where id = p_question_id
     and event_id = v_session.event_id;

  if not found then
    raise exception 'Nie znaleziono pytania';
  end if;

  return jsonb_build_object(
    'correct_option', v_correct_option,
    'is_correct', p_answer = v_correct_option
  );
end;
$$;

revoke all on function public.winter_fest_check_country_quiz_answer(uuid, uuid, integer) from public, anon;
grant execute on function public.winter_fest_check_country_quiz_answer(uuid, uuid, integer) to authenticated;
