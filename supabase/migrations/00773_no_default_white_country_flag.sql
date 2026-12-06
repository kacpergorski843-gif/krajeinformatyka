-- Stop assigning the white-flag emoji to newly created countries.
-- Countries created without an explicitly supplied flag will have an empty flag value.
alter table public.countries
  alter column flag set default '';

create or replace function public.admin_create_country(
  p_name text,
  p_flag text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Brak uprawnień administratora';
  end if;

  insert into public.countries (name, flag)
  values (p_name, coalesce(nullif(p_flag, ''), ''))
  returning id into v_id;

  perform public.grant_starter_factories(v_id);

  insert into public.admin_actions (actor_id, country_id, action, details)
  values (
    auth.uid(),
    v_id,
    'CREATE_COUNTRY',
    jsonb_build_object('name', p_name, 'starter_factories', 3)
  );

  return v_id;
end;
$$;
