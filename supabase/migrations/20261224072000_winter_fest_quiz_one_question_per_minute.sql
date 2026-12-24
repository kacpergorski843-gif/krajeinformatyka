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
  insert into public.winter_fest_quiz_sessions(event_id,user_id,session_date,question_ids,expires_at) values('winter_fest_2026',u,d,qids,now()+interval '5 minutes') returning id into sid;
 end if;
 select jsonb_agg(jsonb_build_object('id',q.id,'question',q.question,'options',q.options) order by x.ord) into result
 from unnest(qids) with ordinality x(id,ord) join public.winter_fest_quiz_questions q on q.id=x.id;
 return jsonb_build_object('session_id',sid,'expires_at',(select expires_at from public.winter_fest_quiz_sessions where id=sid),'questions',result);
end $$;
