do $$
declare
  d text;
  old_decl text := 'v_remaining integer;';
  new_decl text := 'v_remaining integer; v_fort_until timestamptz; v_defender_user uuid;';
  old_marker text := 'select * into v_def from public.countries where id=v_region.country_id for update;';
  new_marker text;
begin
  select pg_get_functiondef('public.launch_reindeer_rocket(uuid,uuid,uuid[])'::regprocedure) into d;

  if position(old_decl in d)=0 or position(old_marker in d)=0 then
    raise exception 'Unexpected launch_reindeer_rocket definition; refusing to patch';
  end if;

  d:=replace(d,old_decl,new_decl);

  new_marker := old_marker || chr(10) || $patch$
 select max(e.ends_at) into v_fort_until
 from public.winter_fest_effects e
 where e.metadata->>'country_id'=v_region.country_id::text
   and e.event_id='winter_fest_2026'
   and e.effect_type='snow_fort_protection'
   and e.starts_at<=v_now and e.ends_at>v_now;

 if v_fort_until is not null then
   select quantity into v_remaining
   from public.winter_fest_country_rockets
   where country_id=p_country_id;
   if coalesce(v_remaining,0)<1 then raise exception 'Brak Rakiety Renifera w arsenale'; end if;

   select p.id into v_defender_user
   from public.profiles p
   where p.country_id=v_region.country_id
   order by p.created_at asc
   limit 1;

   insert into public.missile_strikes(
     attacker_country_id,defender_country_id,region_id,region_name,missile_code,
     result,aa_defense,destroyed,actor_id,region_aa,required_aa
   ) values (
     p_country_id,v_region.country_id,p_region_id,v_region.name,'reindeer_rocket',
     'ANULOWANY FORTEM',v_region.aa_defense,'[]'::jsonb,auth.uid(),v_region.aa_defense,0
   );

   insert into public.transactions(country_id,kind,label,amount_kr,actor_id,details)
   values
     (p_country_id,'WINTER_FEST_STRIKE','Rakieta Renifera — atak anulowany przez fort śnieżny',0,auth.uid(),
       jsonb_build_object('defender_country_id',v_region.country_id,'region_id',p_region_id,
         'result','ANULOWANY FORTEM','fort_protection_until',v_fort_until,'rocket_consumed',false)),
     (v_region.country_id,'DEFENSE','Fort śnieżny anulował atak Rakietą Renifera na region '||v_region.name,0,auth.uid(),
       jsonb_build_object('attacker_country_id',p_country_id,'region_id',p_region_id,
         'result','ANULOWANY FORTEM','fort_protection_until',v_fort_until,'rocket_consumed',false));

   insert into public.winter_fest_audit_log(
     event_id,actor_id,target_user_id,action,entity_type,entity_id,details
   ) values (
     'winter_fest_2026',auth.uid(),v_defender_user,'reindeer_rocket_blocked_by_fort',
     'region',p_region_id::text,
     jsonb_build_object('attacker_country_id',p_country_id,'defender_country_id',v_region.country_id,
       'fort_protection_until',v_fort_until,'rocket_consumed',false)
   );

   return jsonb_build_object(
     'ok',true,'launched',0,'intercepted',1,'impacts',0,'destroyed',0,
     'destroyed_slots','[]'::jsonb,'protected_by_fort',true,
     'fort_protection_until',v_fort_until,'remaining',v_remaining
   );
 end if;
$patch$;

  d:=replace(d,old_marker,new_marker);
  execute d;
end $$;

revoke all on function public.launch_reindeer_rocket(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.launch_reindeer_rocket(uuid,uuid,uuid[]) to authenticated,service_role;
notify pgrst,'reload schema';
