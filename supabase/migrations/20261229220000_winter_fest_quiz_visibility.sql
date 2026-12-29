create table if not exists public.winter_fest_feature_flags (
  event_id text primary key,
  quiz_visible boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

insert into public.winter_fest_feature_flags (event_id, quiz_visible)
values ('winter_fest_2026', false)
on conflict (event_id) do nothing;

alter table public.winter_fest_feature_flags enable row level security;

drop policy if exists winter_fest_feature_flags_read on public.winter_fest_feature_flags;
create policy winter_fest_feature_flags_read
  on public.winter_fest_feature_flags
  for select to authenticated
  using (event_id = 'winter_fest_2026');

revoke all on public.winter_fest_feature_flags from anon, authenticated;
grant select on public.winter_fest_feature_flags to authenticated;

create or replace function public.winter_fest_admin_set_quiz_visibility(p_visible boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
begin
  if v_admin is null or not exists (
    select 1
    from public.user_roles
    where user_id = v_admin
      and role in ('ADMIN', 'MAIN_ADMIN')
  ) then
    raise exception 'Brak uprawnień administratora';
  end if;

  update public.winter_fest_feature_flags
  set quiz_visible = coalesce(p_visible, false),
      updated_at = now(),
      updated_by = v_admin
  where event_id = 'winter_fest_2026';

  if not found then
    raise exception 'Nie znaleziono ustawień Winter Fest';
  end if;
end;
$function$;

revoke all on function public.winter_fest_admin_set_quiz_visibility(boolean) from public, anon;
grant execute on function public.winter_fest_admin_set_quiz_visibility(boolean) to authenticated;
