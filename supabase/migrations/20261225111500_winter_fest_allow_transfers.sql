-- Allow resource and military transfers while Winter Fest gameplay lock is active.
-- All other gameplay restrictions remain unchanged.
do $$
declare d text;
begin
  select pg_get_functiondef('public.transfer_resource(uuid,uuid,text,numeric)'::regprocedure) into d;
  d := replace(d, E' if public.gameplay_lock_blocks() then\n raise exception ''Rozgrywka jest tymczasowo zablokowana na czas Winter Fest'';\n end if;\n\n', '');
  execute d;

  select pg_get_functiondef('public.transfer_military(uuid,uuid,text,numeric,uuid,uuid)'::regprocedure) into d;
  d := replace(d, E' if public.gameplay_lock_blocks() then\n raise exception ''Rozgrywka jest tymczasowo zablokowana na czas Winter Fest'';\n end if;\n\n', '');
  execute d;
end $$;
