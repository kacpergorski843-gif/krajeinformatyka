create table if not exists public.winter_fest_country_inventory (
  id uuid primary key default gen_random_uuid(),
  event_id text not null default 'winter_fest_2026',
  country_id uuid not null references public.countries(id) on delete cascade,
  item_id text not null,
  quantity integer not null default 0 check (quantity >= 0),
  metadata jsonb not null default '{}'::jsonb,
  acquired_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, country_id, item_id)
);

alter table public.winter_fest_country_inventory enable row level security;
drop policy if exists winter_fest_country_inventory_read on public.winter_fest_country_inventory;
create policy winter_fest_country_inventory_read on public.winter_fest_country_inventory
for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.id = auth.uid() and p.country_id = winter_fest_country_inventory.country_id
));

create or replace function public.winter_fest_send_country_gift(p_country_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public','auth'
as $function$
declare
  v_user uuid := auth.uid();
  v_sender_country uuid;
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
  v_completion_key text;
  v_inserted integer := 0;
  v_has_daily_mission boolean;
begin
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if v_user is null then raise exception 'Zaloguj się'; end if;
  select country_id into v_sender_country from public.profiles where id=v_user;
  if v_sender_country is null then raise exception 'Przypisz kraj do swojego konta'; end if;
  if p_country_id is null or not exists(select 1 from public.countries where id=p_country_id) then raise exception 'Wybierz prawidłowy kraj'; end if;
  if p_country_id=v_sender_country then raise exception 'Wybierz inny kraj niż swój'; end if;
  if v_day > date '2026-12-31' then raise exception 'Event zakończony'; end if;

  select exists(select 1 from public.winter_fest_missions where id='daily_gift' and active and mission_type='daily') into v_has_daily_mission;
  if v_has_daily_mission then
    v_completion_key := 'daily_gift:'||v_day::text;
    insert into public.winter_fest_mission_completions(user_id,mission_id,completion_key)
    values(v_user,'daily_gift',v_completion_key)
    on conflict(user_id,mission_id,completion_key) do nothing;
    get diagnostics v_inserted = row_count;
    if v_inserted=0 then raise exception 'Misja Wyślij prezent została już wykonana dzisiaj'; end if;
  end if;

  insert into public.winter_fest_country_inventory(event_id,country_id,item_id,quantity,metadata)
  values('winter_fest_2026',p_country_id,'gift',1,jsonb_build_object('source','daily_gift','sender_country_id',v_sender_country,'sent_by',v_user))
  on conflict(event_id,country_id,item_id) do update
    set quantity=public.winter_fest_country_inventory.quantity+1,metadata=excluded.metadata,updated_at=now();

  insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details)
  values('winter_fest_2026',v_user,v_user,'country_gift_sent','country',p_country_id::text,
    jsonb_build_object('recipient_country_id',p_country_id,'sender_country_id',v_sender_country,'mission_completed',v_inserted>0,'day',v_day));
  return jsonb_build_object('status','sent','recipient_country_id',p_country_id,'mission_completed',v_inserted>0);
end
$function$;

create or replace function public.winter_fest_open_country_gift(p_country_id uuid,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path to 'public','auth'
as $function$
declare
  v_user uuid := auth.uid();
  v_user_country uuid;
  v_country_inventory public.winter_fest_country_inventory%rowtype;
  v_personal_inventory_id uuid;
  v_result jsonb;
begin
  if not public.winter_fest_access_allowed() then raise exception 'Winter Fest został zakończony'; end if;
  if v_user is null then raise exception 'Zaloguj się'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'Nieprawidłowy klucz operacji'; end if;
  select country_id into v_user_country from public.profiles where id=v_user;
  if v_user_country is null or v_user_country<>p_country_id then raise exception 'Nie masz dostępu do ekwipunku tego kraju'; end if;

  select * into v_country_inventory from public.winter_fest_country_inventory
  where event_id='winter_fest_2026' and country_id=p_country_id and item_id='gift' and quantity>0 for update;
  if not found then raise exception 'Ten kraj nie ma worka prezentów'; end if;

  update public.winter_fest_country_inventory set quantity=quantity-1,updated_at=now() where id=v_country_inventory.id;
  insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity,metadata)
  values('winter_fest_2026',v_user,'gift',1,jsonb_build_object('source','country_inventory','country_id',p_country_id))
  on conflict(event_id,user_id,item_id) do update
    set quantity=public.winter_fest_inventory.quantity+1,metadata=excluded.metadata
  returning id into v_personal_inventory_id;

  v_result := public.winter_fest_open_gift_bag(v_personal_inventory_id,p_idempotency_key);
  return v_result || jsonb_build_object('source_country_id',p_country_id);
end
$function$;

update public.winter_fest_missions set verification='automatic',
description='Wyślij worek prezentów do innego kraju. Każdy gracz z dostępem do tego kraju może go otworzyć.'
where id='daily_gift';

revoke all on function public.winter_fest_send_country_gift(uuid) from public,anon;
grant execute on function public.winter_fest_send_country_gift(uuid) to authenticated;
revoke all on function public.winter_fest_open_country_gift(uuid,text) from public,anon;
grant execute on function public.winter_fest_open_country_gift(uuid,text) to authenticated;
grant select on public.winter_fest_country_inventory to authenticated;
