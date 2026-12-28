create or replace function public.winter_fest_start_country_quiz()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  u uuid := auth.uid();
  d date := (now() at time zone 'Europe/Warsaw')::date;
  quiz_day date;
  sid uuid;
  qids uuid[];
  result jsonb;
begin
  if u is null then raise exception 'Wymagane logowanie'; end if;
  perform pg_advisory_xact_lock(hashtextextended('winter_fest_quiz:' || u::text, 0));

  select id, question_ids, session_date
    into sid, qids, quiz_day
  from public.winter_fest_quiz_sessions
  where event_id = 'winter_fest_2026'
    and user_id = u
    and submitted_at is null
  order by session_date asc, started_at asc
  limit 1
  for update;

  if sid is not null then
    update public.winter_fest_quiz_sessions
       set expires_at = now() + interval '5 minutes'
     where id = sid;
  else
    select candidate::date
      into quiz_day
    from generate_series(date '2026-12-24', d, interval '1 day') as days(candidate)
    where not exists (
      select 1
      from public.winter_fest_quiz_sessions s
      where s.event_id = 'winter_fest_2026'
        and s.user_id = u
        and s.session_date = candidate::date
        and s.submitted_at is not null
    )
    order by candidate
    limit 1;

    if quiz_day is null then
      raise exception 'Wykonałeś już wszystkie dostępne quizy dzienne.';
    end if;

    select array_agg(p.id order by p.random_order)
      into qids
    from (
      select q.id, random() as random_order
      from public.winter_fest_quiz_questions q
      where q.event_id = 'winter_fest_2026'
        and q.active
        and not exists (
          select 1
          from public.winter_fest_quiz_user_drawn_questions drawn
          where drawn.event_id = q.event_id
            and drawn.user_id = u
            and drawn.question_id = q.id
        )
      order by random()
      limit 5
    ) p;

    if coalesce(array_length(qids, 1), 0) < 5 then
      raise exception 'Brakuje dostępnych pytań do przygotowania kolejnego quizu. Administrator musi dodać pytania.';
    end if;

    insert into public.winter_fest_quiz_sessions(event_id, user_id, session_date, question_ids, expires_at)
    values ('winter_fest_2026', u, quiz_day, qids, now() + interval '5 minutes')
    returning id into sid;

    insert into public.winter_fest_quiz_user_drawn_questions(event_id, user_id, question_id, first_session_id)
    select 'winter_fest_2026', u, unnest(qids), sid
    on conflict (event_id, user_id, question_id) do nothing;
  end if;

  select jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'options', q.options) order by x.ord)
    into result
  from unnest(qids) with ordinality x(id, ord)
  join public.winter_fest_quiz_questions q on q.id = x.id;

  if coalesce(jsonb_array_length(result), 0) <> coalesce(cardinality(qids), 0) then
    raise exception 'Nie udało się odtworzyć pytań tego quizu';
  end if;

  return jsonb_build_object(
    'session_id', sid,
    'session_date', quiz_day,
    'expires_at', (select expires_at from public.winter_fest_quiz_sessions where id = sid),
    'questions', result
  );
end;
$function$;

create or replace function public.winter_fest_submit_country_quiz(p_session_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  u uuid := auth.uid();
  s public.winter_fest_quiz_sessions%rowtype;
  correct_count integer;
  valid_count integer;
begin
  if u is null then raise exception 'Wymagane logowanie'; end if;
  select * into s
  from public.winter_fest_quiz_sessions
  where id = p_session_id and user_id = u
  for update;
  if not found then raise exception 'Nie znaleziono quizu'; end if;
  if s.submitted_at is not null then raise exception 'Quiz został już wysłany'; end if;
  if now() > s.expires_at then raise exception 'Minęła minuta na rozwiązanie quizu'; end if;
  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) <> cardinality(s.question_ids) then
    raise exception 'Odpowiedz na wszystkie pytania';
  end if;

  select count(*),
         count(*) filter (
           where q.correct_option = -1
              or (a.value->>'answer')::integer = q.correct_option
         )
    into valid_count, correct_count
  from jsonb_array_elements(p_answers) a(value)
  join public.winter_fest_quiz_questions q
    on q.id = (a.value->>'question_id')::uuid
   and q.id = any(s.question_ids)
  where (a.value->>'answer') ~ '^[0-3]$'
    and (a.value->>'answer')::integer < jsonb_array_length(q.options);

  if valid_count <> cardinality(s.question_ids)
     or (select count(distinct value->>'question_id')
         from jsonb_array_elements(p_answers)) <> cardinality(s.question_ids) then
    raise exception 'Nieprawidłowe odpowiedzi';
  end if;

  update public.winter_fest_quiz_sessions
     set submitted_at = now(), score = correct_count
   where id = s.id;

  insert into public.winter_fest_mission_completions(user_id, mission_id, completion_key)
  values (u, 'permanent_country_quiz', 'permanent_country_quiz:' || s.session_date::text)
  on conflict do nothing;

  return jsonb_build_object(
    'score', correct_count,
    'total', cardinality(s.question_ids),
    'passed', correct_count = cardinality(s.question_ids),
    'session_date', s.session_date
  );
end;
$function$;

revoke all on function public.winter_fest_start_country_quiz() from public, anon;
grant execute on function public.winter_fest_start_country_quiz() to authenticated;
revoke all on function public.winter_fest_submit_country_quiz(uuid, jsonb) from public, anon;
grant execute on function public.winter_fest_submit_country_quiz(uuid, jsonb) to authenticated;