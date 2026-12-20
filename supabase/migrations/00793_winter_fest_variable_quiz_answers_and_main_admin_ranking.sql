alter table public.winter_fest_quiz_questions
  drop constraint if exists winter_fest_quiz_questions_options_check,
  drop constraint if exists winter_fest_quiz_questions_correct_option_check;

alter table public.winter_fest_quiz_questions
  add constraint winter_fest_quiz_questions_options_check
    check (
      jsonb_typeof(options) = 'array'
      and jsonb_array_length(options) between 2 and 4
    ),
  add constraint winter_fest_quiz_questions_correct_option_check
    check (
      correct_option >= 0
      and correct_option < jsonb_array_length(options)
    );

create or replace function public.winter_fest_admin_save_quiz_question(
  p_id uuid,
  p_question text,
  p_options jsonb,
  p_correct_option smallint,
  p_active boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = 'public', 'auth'
as $$
declare
  u uuid := auth.uid();
  result_id uuid;
begin
  if u is null or not exists (
    select 1 from public.user_roles
    where user_id = u and role in ('ADMIN', 'MAIN_ADMIN')
  ) then
    raise exception 'Brak uprawnień';
  end if;

  if length(trim(p_question)) not between 5 and 500
    or coalesce(jsonb_typeof(p_options), '') <> 'array'
    or coalesce(jsonb_array_length(p_options), 0) not between 2 and 4
    or coalesce(p_correct_option, -1) < 0
    or coalesce(p_correct_option, -1) >= coalesce(jsonb_array_length(p_options), 0)
  then
    raise exception 'Nieprawidłowe pytanie lub odpowiedzi';
  end if;

  if exists (
    select 1 from jsonb_array_elements_text(p_options) as opt(value)
    where length(trim(value)) = 0
  ) then
    raise exception 'Każda odpowiedź musi mieć treść';
  end if;

  if p_id is null then
    insert into public.winter_fest_quiz_questions(
      event_id, question, options, correct_option, active, created_by
    )
    values (
      'winter_fest_2026', trim(p_question), p_options, p_correct_option, coalesce(p_active, true), u
    )
    returning id into result_id;
  else
    update public.winter_fest_quiz_questions
    set question = trim(p_question),
        options = p_options,
        correct_option = p_correct_option,
        active = coalesce(p_active, true),
        updated_at = now()
    where id = p_id and event_id = 'winter_fest_2026'
    returning id into result_id;

    if result_id is null then
      raise exception 'Nie znaleziono pytania';
    end if;
  end if;

  return result_id;
end;
$$;

create or replace function public.winter_fest_get_rankings(p_limit integer default 50)
returns table(
  ranking_type text,
  user_id uuid,
  display_name text,
  username text,
  snowflakes bigint,
  candy_canes bigint,
  score bigint
)
language sql
stable
security definer
set search_path to 'public', 'auth'
as $function$
  with wallets as (
    select w.user_id, p.display_name, p.username,
           w.snowflakes::bigint, w.candy_canes::bigint
    from public.winter_fest_wallets w
    join public.profiles p on p.id = w.user_id
    where auth.uid() is not null
      and (
        not exists (
          select 1 from public.user_roles ur
          where ur.user_id = w.user_id and ur.role = 'MAIN_ADMIN'
        )
        or w.user_id = auth.uid()
      )
  ),
  snow as (
    select 'snowflakes'::text ranking_type, user_id, display_name, username,
           snowflakes, candy_canes, snowflakes score
    from wallets
    order by snowflakes desc, user_id
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  ),
  candy as (
    select 'candy_canes'::text ranking_type, user_id, display_name, username,
           snowflakes, candy_canes, candy_canes score
    from wallets
    order by candy_canes desc, user_id
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  ),
  activity_counts as (
    select user_id, count(*)::bigint score
    from (
      select c.user_id from public.winter_fest_claims c
      where c.created_at >= (
        select starts_at from public.winter_fest_events where id = 'winter_fest_2026'
      )
      union all
      select v.user_id from public.winter_fest_activity_votes v
      join public.winter_fest_activity_sessions s
        on s.id = v.session_id and s.event_id = 'winter_fest_2026'
      union all
      select u.user_id from public.winter_fest_item_uses u
      where u.event_id = 'winter_fest_2026'
      union all
      select g.user_id from public.winter_fest_gift_openings g
      where g.event_id = 'winter_fest_2026'
    ) actions
    group by user_id
  ),
  active as (
    select 'activity'::text ranking_type, w.user_id, w.display_name, w.username,
           w.snowflakes, w.candy_canes, coalesce(a.score, 0)::bigint score
    from wallets w
    left join activity_counts a on a.user_id = w.user_id
    order by coalesce(a.score, 0) desc, w.user_id
    limit greatest(1, least(coalesce(p_limit, 50), 100))
  )
  select * from snow
  union all select * from candy
  union all select * from active;
$function$;

revoke all on function public.winter_fest_admin_save_quiz_question(uuid, text, jsonb, smallint, boolean) from public, anon;
grant execute on function public.winter_fest_admin_save_quiz_question(uuid, text, jsonb, smallint, boolean) to authenticated;
revoke all on function public.winter_fest_get_rankings(integer) from public, anon;
grant execute on function public.winter_fest_get_rankings(integer) to authenticated;
