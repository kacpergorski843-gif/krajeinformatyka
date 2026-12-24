create or replace function public.winter_fest_submit_mission(p_mission_id text, p_proof text default '')
returns uuid
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  uid uuid := auth.uid();
  m public.winter_fest_missions%rowtype;
  d date := (now() at time zone 'Europe/Warsaw')::date;
  sid uuid;
begin
  if not public.winter_fest_access_allowed() then
    raise exception 'Winter Fest został zakończony';
  end if;
  if uid is null then raise exception 'Zaloguj się'; end if;

  select * into m from public.winter_fest_missions where id=p_mission_id and active;
  if not found then raise exception 'Nie znaleziono aktywnej misji'; end if;

  if m.id='daily_wishes' and d<>date '2026-12-24' then
    raise exception 'Misja Wyślij życzenia jest dostępna tylko 24 grudnia';
  end if;
  if m.mission_type='daily' and d>date '2026-12-31' then raise exception 'Event zakończony'; end if;
  if m.verification='automatic' then raise exception 'Ta misja jest weryfikowana automatycznie'; end if;
  if length(trim(coalesce(p_proof,'')))<3 then raise exception 'Dodaj krótki opis lub dowód wykonania'; end if;

  insert into public.winter_fest_mission_submissions(user_id,mission_id,mission_date,proof)
  values(uid,m.id,case when m.mission_type='daily' then d else null end,trim(p_proof))
  returning id into sid;
  return sid;
exception when unique_violation then
  raise exception 'Zgłoszenie tej misji już istnieje';
end
$function$;