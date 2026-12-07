-- Standardize empty country flags and prevent placeholder assignment.
alter table public.countries
  alter column flag set default '';

update public.countries
set flag = ''
where flag = chr(127987) || chr(65039);

create or replace function public.admin_review_country_suggestion(p_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s country_suggestions;
  v_country uuid;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Brak uprawnień administratora';
  end if;

  select * into s
  from public.country_suggestions
  where id = p_id
  for update;

  if not found then
    raise exception 'Nie znaleziono propozycji';
  end if;

  if s.status <> 'PENDING' then
    raise exception 'Propozycja została już rozpatrzona';
  end if;

  if p_accept then
    if exists (
      select 1 from public.profiles
      where id = s.user_id and country_id is not null
    ) then
      raise exception 'Gracz ma już przypisane państwo';
    end if;

    v_country := public.admin_create_country_for_user(s.user_id, s.name, '');

    update public.country_suggestions
    set status = 'ACCEPTED',
        country_id = v_country,
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where id = p_id;
  else
    update public.country_suggestions
    set status = 'REJECTED',
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where id = p_id;

    insert into public.admin_actions(actor_id, action, details)
    values (
      auth.uid(),
      'REJECT_COUNTRY_SUGGESTION',
      jsonb_build_object('name', s.name, 'user_id', s.user_id)
    );
  end if;

  return jsonb_build_object('ok', true, 'country_id', v_country);
end;
$$;

revoke all on function public.admin_review_country_suggestion(uuid, boolean) from public, anon;
grant execute on function public.admin_review_country_suggestion(uuid, boolean) to authenticated;
