create or replace function public.winter_fest_start_country_quiz()
returns jsonb language plpgsql security definer set search_path to 'public','auth'
as $function$
declare
  u uuid:=auth.uid();
  d date:=(now() at time zone 'Europe/Warsaw')::date;
  sid uuid;
  qids uuid[];
  result jsonb;
begin
  if u is null then raise exception 'Wymagane logowanie'; end if;
  perform pg_advisory_xact_lock(hashtextextended('winter_fest_quiz:'||u::text,0));

  select id,question_ids into sid,qids
  from public.winter_fest_quiz_sessions
  where event_id='winter_fest_2026' and user_id=u and submitted_at is null
  order by session_date asc,started_at asc
  limit 1 for update;

  if sid is not null then
    update public.winter_fest_quiz_sessions set expires_at=now()+interval '5 minutes' where id=sid;
  else
    select id into sid from public.winter_fest_quiz_sessions
    where event_id='winter_fest_2026' and user_id=u and session_date=d and submitted_at is not null limit 1;
    if sid is not null then raise exception 'Dzisiejszy quiz został już ukończony'; end if;

    select array_agg(p.id order by p.random_order) into qids
    from (
      select q.id,random() as random_order
      from public.winter_fest_quiz_questions q
      where q.event_id='winter_fest_2026' and q.active
        and not exists (
          select 1 from public.winter_fest_quiz_user_drawn_questions drawn
          where drawn.event_id=q.event_id and drawn.user_id=u and drawn.question_id=q.id
        )
      order by random() limit 5
    ) p;

    if coalesce(array_length(qids,1),0)<5 then
      raise exception 'Masz już wykorzystane wszystkie dostępne pytania. Nie można ponownie wylosować tych samych pytań.';
    end if;

    insert into public.winter_fest_quiz_sessions(event_id,user_id,session_date,question_ids,expires_at)
    values('winter_fest_2026',u,d,qids,now()+interval '5 minutes') returning id into sid;

    insert into public.winter_fest_quiz_user_drawn_questions(event_id,user_id,question_id,first_session_id)
    select 'winter_fest_2026',u,unnest(qids),sid
    on conflict(event_id,user_id,question_id) do nothing;
  end if;

  select jsonb_agg(jsonb_build_object('id',q.id,'question',q.question,'options',q.options) order by x.ord)
    into result
  from unnest(qids) with ordinality x(id,ord)
  join public.winter_fest_quiz_questions q on q.id=x.id;

  if coalesce(jsonb_array_length(result),0)<>coalesce(cardinality(qids),0) then
    raise exception 'Nie udało się odtworzyć pytań tego quizu';
  end if;

  return jsonb_build_object('session_id',sid,'expires_at',(select expires_at from public.winter_fest_quiz_sessions where id=sid),'questions',result);
end
$function$;