-- Record each successful gift-bag opening in the owning country's operations history.
do $body$
declare
  v_def text;
  v_new text;
  v_marker text := $marker$  return jsonb_build_object('status','opened','opening_id',v_open_id,'rewards',v_rewards);$marker$;
  v_insert text := $ins$  if v_country is not null then
    insert into public.transactions(country_id,kind,label,amount_kr,actor_id,details)
    values(
      v_country,
      'WINTER_FEST_REWARD',
      'Nagrody z worka prezentów',
      0,
      v_user,
      jsonb_build_object('source','winter_fest_gift_bag','opening_id',v_open_id,'rewards',v_rewards)
    );
  end if;
$ins$;
begin
  select pg_get_functiondef('public.winter_fest_open_gift_bag(uuid,text)'::regprocedure) into v_def;
  if position('WINTER_FEST_REWARD' in v_def)>0 then
    raise notice 'Gift bag rewards are already recorded in country history';
    return;
  end if;
  if position(v_marker in v_def)=0 then
    raise exception 'Could not locate gift bag success return marker';
  end if;
  v_new := replace(v_def,v_marker,v_insert||v_marker);
  execute v_new;
end;
$body$;
-- Backfill gift bags already opened before this history entry existed.
insert into public.transactions(country_id,kind,label,amount_kr,actor_id,details,created_at)
select
  p.country_id,
  'WINTER_FEST_REWARD',
  'Nagrody z worka prezentów',
  0,
  g.user_id,
  jsonb_build_object('source','winter_fest_gift_bag','opening_id',g.id,'rewards',g.rewards),
  g.created_at
from public.winter_fest_gift_openings g
join public.profiles p on p.id=g.user_id
where g.event_id='winter_fest_2026'
  and p.country_id is not null
  and not exists (
    select 1 from public.transactions t
    where t.country_id=p.country_id
      and t.kind='WINTER_FEST_REWARD'
      and t.details->>'opening_id'=g.id::text
  );

notify pgrst,'reload schema';
