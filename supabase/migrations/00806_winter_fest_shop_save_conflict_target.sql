-- winter_fest_shop_items has a primary key on id, not a unique
-- constraint on (event_id, id). Use the actual primary-key conflict target.
do $$
declare d text;
begin
 select pg_get_functiondef('public.winter_fest_admin_save_shop_item(text,text,text,bigint,text,bigint,text,text,boolean,jsonb)'::regprocedure) into d;
 if position('on conflict(event_id,id)' in lower(d))=0 then
   if position('on conflict(id)' in lower(d))>0 then return; end if;
   raise exception 'Unexpected winter_fest_admin_save_shop_item definition';
 end if;
 d:=replace(d,'on conflict(event_id,id)','on conflict(id)');
 execute d;
end $$;
