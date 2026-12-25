create or replace function public.winter_fest_get_quiz_rankings(p_limit integer default 50)
returns table (
  user_id uuid,
  display_name text,
  username text,
  correct_answers bigint,
  completed_quizzes bigint,
  total_questions bigint
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    s.user_id,
    p.display_name,
    p.username,
    coalesce(sum(s.score), 0)::bigint as correct_answers,
    count(*)::bigint as completed_quizzes,
    coalesce(sum(cardinality(s.question_ids)), 0)::bigint as total_questions
  from public.winter_fest_quiz_sessions s
  join public.profiles p on p.id = s.user_id
  where s.event_id = 'winter_fest_2026'
    and s.submitted_at is not null
    and s.score is not null
    and auth.uid() is not null
    and not exists (
      select 1 from public.user_roles ur
      where ur.user_id = s.user_id and ur.role = 'MAIN_ADMIN'
    )
  group by s.user_id, p.display_name, p.username
  order by sum(s.score) desc, count(*) desc, s.user_id
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$function$;

revoke all on function public.winter_fest_get_quiz_rankings(integer) from public, anon;
grant execute on function public.winter_fest_get_quiz_rankings(integer) to authenticated;
