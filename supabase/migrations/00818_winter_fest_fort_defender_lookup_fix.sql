do $$
declare
  d text;
  broken text := 'select p.id into v_defender_user' || chr(10) ||
    '    from public.profiles p' || chr(10) ||
    '    where e.metadata->>''country_id'' = v_region.country_id::text';
  fixed text := 'select p.id into v_defender_user' || chr(10) ||
    '    from public.profiles p' || chr(10) ||
    '    where p.country_id = v_region.country_id';
begin
  select pg_get_functiondef('public.launch_missile(uuid,text,uuid,uuid[],text)'::regprocedure) into d;
  if position(broken in d)=0 then
    raise exception 'Expected defender-user lookup not found; refusing to patch';
  end if;
  d:=replace(d,broken,fixed);
  execute d;
end $$;
