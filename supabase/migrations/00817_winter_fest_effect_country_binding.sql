do $$
declare
  d text;
  old_elf text := 'when ''elf'' then v_effect := ''extra_war_vote'';';
  new_elf text := 'when ''elf'' then if v_country is null then raise exception ''Najpierw musisz posiadać państwo, aby aktywować Elfa''; end if; v_effect := ''extra_war_vote'';';
  old_fort text := 'when ''fort'' then v_effect := ''snow_fort_protection'';';
  new_fort text := 'when ''fort'' then if v_country is null then raise exception ''Najpierw musisz posiadać państwo, aby aktywować fort śnieżny''; end if; v_effect := ''snow_fort_protection'';';
begin
  select pg_get_functiondef('public.winter_fest_use_item(uuid,jsonb,text)'::regprocedure) into d;
  if position(old_elf in d)=0 or position(old_fort in d)=0 then
    raise exception 'Unexpected winter_fest_use_item definition; refusing to patch';
  end if;
  d:=replace(d,old_elf,new_elf);
  d:=replace(d,old_fort,new_fort);
  execute d;
end $$;

create or replace function public.winter_fest_guard_snow_fort()
returns trigger language plpgsql security definer
set search_path = public, auth
as $$
declare
  v_region_id uuid := old.region_id;
  v_country_id uuid;
  v_actor uuid := auth.uid();
  v_fort_until timestamptz;
begin
  select r.country_id into v_country_id from public.regions r where r.id=v_region_id;

  select max(e.ends_at) into v_fort_until
  from public.winter_fest_effects e
  where e.metadata->>'country_id'=v_country_id::text
    and e.event_id='winter_fest_2026'
    and e.effect_type='snow_fort_protection'
    and e.starts_at<=now() and e.ends_at>now();

  if v_fort_until is null then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;

  if v_actor is not null and (
    exists(select 1 from public.profiles p where p.id=v_actor and p.country_id=v_country_id)
    or exists(select 1 from public.user_roles ur where ur.user_id=v_actor and ur.role in ('ADMIN','MAIN_ADMIN'))
  ) then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;

  raise exception 'Fort śnieżny chroni to państwo przed niszczeniem budynków do %',
    to_char(v_fort_until at time zone 'Europe/Warsaw','DD.MM.YYYY HH24:MI');
end;
$$;
revoke all on function public.winter_fest_guard_snow_fort() from public,anon,authenticated;

do $$
declare
  d text;
  old_join text := 'join public.profiles p on p.id = e.user_id';
  old_where text := 'where p.country_id = v_region.country_id';
  new_where text := 'where e.metadata->>''country_id'' = v_region.country_id::text';
begin
  select pg_get_functiondef('public.launch_missile(uuid,text,uuid,uuid[],text)'::regprocedure) into d;
  if position(old_join in d)=0 or position(old_where in d)=0 then
    raise exception 'Unexpected launch_missile definition; refusing to patch';
  end if;
  d:=replace(d,old_join,'');
  d:=replace(d,old_where,new_where);
  execute d;
end $$;

notify pgrst,'reload schema';
