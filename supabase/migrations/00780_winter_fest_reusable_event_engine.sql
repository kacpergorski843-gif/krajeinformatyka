-- Winter Fest reusable event engine foundation.
create table if not exists public.winter_fest_events (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'Europe/Warsaw',
  status text not null default 'draft' check (status in ('draft','scheduled','active','paused','ended')),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
insert into public.winter_fest_events(id,title,starts_at,ends_at,timezone,status,settings)
values ('winter_fest_2026','Winter Fest 2026','2026-12-01 00:00:00+01','2027-01-01 00:00:00+01','Europe/Warsaw','active',
'{"daily_login":{"snowflakes":50,"candy_canes":10},"daily_reset":"00:00","boss_hour":"15:00","santa_shoot_hour":"12:00"}'::jsonb)
on conflict (id) do nothing;

create table if not exists public.winter_fest_transactions (
 id uuid primary key default gen_random_uuid(), event_id text not null references public.winter_fest_events(id),
 user_id uuid not null, currency text not null check(currency in ('snowflakes','candy_canes')),
 amount bigint not null check(amount <> 0), balance_after bigint not null check(balance_after >= 0),
 transaction_type text not null, reference_type text, reference_id text, idempotency_key text not null,
 metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
 unique(event_id,user_id,idempotency_key)
);
create index if not exists winter_fest_transactions_user_created_idx on public.winter_fest_transactions(user_id,created_at desc);

create table if not exists public.winter_fest_shop_items (
 id text primary key, event_id text not null references public.winter_fest_events(id), name text not null,
 description text not null default '', price bigint not null check(price > 0),
 currency text not null check(currency in ('snowflakes','candy_canes')), item_type text not null,
 stock_limit integer, daily_limit integer, active boolean not null default true,
 metadata jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now()
);
create table if not exists public.winter_fest_inventory (
 id uuid primary key default gen_random_uuid(), event_id text not null references public.winter_fest_events(id),
 user_id uuid not null, item_id text not null references public.winter_fest_shop_items(id),
 quantity integer not null default 1 check(quantity > 0), acquired_at timestamptz not null default now(),
 expires_at timestamptz, metadata jsonb not null default '{}'::jsonb, unique(event_id,user_id,item_id)
);
create table if not exists public.winter_fest_item_uses (
 id uuid primary key default gen_random_uuid(), event_id text not null references public.winter_fest_events(id),
 user_id uuid not null, inventory_id uuid not null references public.winter_fest_inventory(id), item_id text not null,
 target jsonb not null default '{}'::jsonb, result jsonb not null default '{}'::jsonb,
 idempotency_key text not null, used_at timestamptz not null default now(), unique(event_id,user_id,idempotency_key)
);
create table if not exists public.winter_fest_effects (
 id uuid primary key default gen_random_uuid(), event_id text not null references public.winter_fest_events(id),
 user_id uuid not null, effect_type text not null, source_item_id text,
 starts_at timestamptz not null default now(), ends_at timestamptz not null,
 metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), check(ends_at > starts_at)
);
create index if not exists winter_fest_effects_active_idx on public.winter_fest_effects(user_id,ends_at);
create table if not exists public.winter_fest_activity_sessions (
 id uuid primary key default gen_random_uuid(), event_id text not null references public.winter_fest_events(id),
 activity_type text not null check(activity_type in ('snowman','santa_boss','santa_shoot')),
 session_date date not null, starts_at timestamptz not null, ends_at timestamptz not null,
 status text not null default 'scheduled' check(status in ('scheduled','active','resolved','cancelled')),
 target_votes integer not null default 1 check(target_votes > 0), result jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(), unique(event_id,activity_type,session_date), check(ends_at > starts_at)
);
create table if not exists public.winter_fest_activity_votes (
 id uuid primary key default gen_random_uuid(), session_id uuid not null references public.winter_fest_activity_sessions(id),
 user_id uuid not null, vote_value text not null, created_at timestamptz not null default now(), unique(session_id,user_id)
);
create table if not exists public.winter_fest_audit_log (
 id uuid primary key default gen_random_uuid(), event_id text not null references public.winter_fest_events(id),
 actor_id uuid, target_user_id uuid, action text not null, entity_type text, entity_id text,
 details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
do $$ declare t text; begin foreach t in array array['winter_fest_events','winter_fest_transactions','winter_fest_shop_items','winter_fest_inventory','winter_fest_item_uses','winter_fest_effects','winter_fest_activity_sessions','winter_fest_activity_votes','winter_fest_audit_log'] loop execute format('alter table public.%I enable row level security',t); end loop; end $$;
drop policy if exists winter_fest_events_read on public.winter_fest_events;
create policy winter_fest_events_read on public.winter_fest_events for select to authenticated using (true);
drop policy if exists winter_fest_transactions_owner_read on public.winter_fest_transactions;
create policy winter_fest_transactions_owner_read on public.winter_fest_transactions for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists winter_fest_shop_items_read on public.winter_fest_shop_items;
create policy winter_fest_shop_items_read on public.winter_fest_shop_items for select to authenticated using (active=true);
drop policy if exists winter_fest_inventory_owner_read on public.winter_fest_inventory;
create policy winter_fest_inventory_owner_read on public.winter_fest_inventory for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists winter_fest_item_uses_owner_read on public.winter_fest_item_uses;
create policy winter_fest_item_uses_owner_read on public.winter_fest_item_uses for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists winter_fest_effects_owner_read on public.winter_fest_effects;
create policy winter_fest_effects_owner_read on public.winter_fest_effects for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists winter_fest_sessions_read on public.winter_fest_activity_sessions;
create policy winter_fest_sessions_read on public.winter_fest_activity_sessions for select to authenticated using (true);
drop policy if exists winter_fest_votes_owner_read on public.winter_fest_activity_votes;
create policy winter_fest_votes_owner_read on public.winter_fest_activity_votes for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists winter_fest_audit_admin_read on public.winter_fest_audit_log;
create policy winter_fest_audit_admin_read on public.winter_fest_audit_log for select to authenticated using (exists(select 1 from public.user_roles ur where ur.user_id=(select auth.uid()) and ur.role in ('ADMIN','MAIN_ADMIN')));
grant select on public.winter_fest_events,public.winter_fest_transactions,public.winter_fest_shop_items,public.winter_fest_inventory,public.winter_fest_item_uses,public.winter_fest_effects,public.winter_fest_activity_sessions,public.winter_fest_activity_votes,public.winter_fest_audit_log to authenticated;
insert into public.winter_fest_shop_items(id,event_id,name,description,price,currency,item_type,active,metadata) values
 ('rocket','winter_fest_2026','Rakieta renifer','Niszczy do 3 budynków; blokuje odbudowę na 10 godzin.',500,'candy_canes','consumable',true,'{"daily_limit":2,"max_targets":3,"rebuild_lock_hours":10}'::jsonb),
 ('sleigh','winter_fest_2026','Sanie Świętego Mikołaja','Zwiększa zarobki o 30% przez 3 dni.',1000,'candy_canes','boost',true,'{"bonus_percent":30,"duration_hours":72}'::jsonb),
 ('elf','winter_fest_2026','Elf','Dodaje 1 głos w wojnie; maksymalnie 5 na wojnę.',500,'candy_canes','war_vote',true,'{"extra_votes":1,"max_per_war":5}'::jsonb),
 ('gift','winter_fest_2026','Worek prezentów','Losowy przedmiot z puli nagród eventu.',1500,'candy_canes','lootbox',true,'{"reward_pool":"winter_fest_2026"}'::jsonb),
 ('fort','winter_fest_2026','Fort śnieżny','Anuluje atak na region i zapewnia 48 godzin ochrony.',5000,'snowflakes','protection',true,'{"protection_hours":48}'::jsonb)
on conflict(id) do update set name=excluded.name,description=excluded.description,price=excluded.price,currency=excluded.currency,item_type=excluded.item_type,active=excluded.active,metadata=excluded.metadata,updated_at=now();
create or replace function public.winter_fest_purchase(p_item_id text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_item public.winter_fest_shop_items%rowtype; v_wallet public.winter_fest_wallets%rowtype; v_qty integer; v_balance bigint; v_event text:='winter_fest_2026';
begin
 if v_user is null then raise exception 'Wymagane logowanie'; end if;
 if p_idempotency_key is null or length(p_idempotency_key)<8 or length(p_idempotency_key)>128 then raise exception 'Nieprawidłowy klucz operacji'; end if;
 if exists(select 1 from public.winter_fest_transactions where user_id=v_user and event_id=v_event and idempotency_key=p_idempotency_key) then return jsonb_build_object('status','already_processed'); end if;
 select * into v_item from public.winter_fest_shop_items where id=p_item_id and event_id=v_event and active for update;
 if not found then raise exception 'Przedmiot jest niedostępny'; end if;
 select coalesce(sum(quantity),0)::integer into v_qty from public.winter_fest_inventory where user_id=v_user and item_id=p_item_id and event_id=v_event;
 if v_item.stock_limit is not null and v_qty>=v_item.stock_limit then raise exception 'Osiągnięto limit przedmiotu'; end if;
 if v_item.daily_limit is not null and (select count(*) from public.winter_fest_transactions where user_id=v_user and event_id=v_event and transaction_type='purchase' and reference_id=p_item_id and created_at >= date_trunc('day',now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw')>=v_item.daily_limit then raise exception 'Osiągnięto dzienny limit zakupu'; end if;
 insert into public.winter_fest_wallets(user_id,snowflakes,candy_canes) values(v_user,0,0) on conflict(user_id) do nothing;
 select * into v_wallet from public.winter_fest_wallets where user_id=v_user for update;
 v_balance:=case when v_item.currency='snowflakes' then v_wallet.snowflakes else v_wallet.candy_canes end;
 if v_balance<v_item.price then raise exception 'Za mało środków'; end if;
 if v_item.currency='snowflakes' then update public.winter_fest_wallets set snowflakes=snowflakes-v_item.price,updated_at=now() where user_id=v_user returning snowflakes into v_balance;
 else update public.winter_fest_wallets set candy_canes=candy_canes-v_item.price,updated_at=now() where user_id=v_user returning candy_canes into v_balance; end if;
 insert into public.winter_fest_inventory(event_id,user_id,item_id,quantity) values(v_event,v_user,p_item_id,1) on conflict(event_id,user_id,item_id) do update set quantity=public.winter_fest_inventory.quantity+1;
 insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key) values(v_event,v_user,v_item.currency,-v_item.price,v_balance,'purchase','shop_item',p_item_id,p_idempotency_key);
 insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details) values(v_event,v_user,v_user,'purchase','shop_item',p_item_id,jsonb_build_object('price',v_item.price,'currency',v_item.currency));
 return jsonb_build_object('status','purchased','item_id',p_item_id,'currency',v_item.currency,'balance_after',v_balance);
end $$;
revoke all on function public.winter_fest_purchase(text,text) from public,anon;
grant execute on function public.winter_fest_purchase(text,text) to authenticated;
create or replace function public.winter_fest_admin_adjust_wallet(p_user_id uuid,p_currency text,p_amount bigint,p_reason text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_admin uuid:=auth.uid(); v_balance bigint; v_event text:='winter_fest_2026';
begin
 if v_admin is null or not exists(select 1 from public.user_roles where user_id=v_admin and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień administratora'; end if;
 if p_user_id is null or p_currency not in ('snowflakes','candy_canes') or p_amount=0 or abs(p_amount)>1000000 or nullif(trim(p_reason),'') is null then raise exception 'Nieprawidłowe dane korekty'; end if;
 if p_idempotency_key is null or length(p_idempotency_key)<8 then raise exception 'Nieprawidłowy klucz operacji'; end if;
 if exists(select 1 from public.winter_fest_transactions where user_id=p_user_id and event_id=v_event and idempotency_key=p_idempotency_key) then return jsonb_build_object('status','already_processed'); end if;
 insert into public.winter_fest_wallets(user_id,snowflakes,candy_canes) values(p_user_id,0,0) on conflict(user_id) do nothing;
 perform 1 from public.winter_fest_wallets where user_id=p_user_id for update;
 if p_currency='snowflakes' then update public.winter_fest_wallets set snowflakes=snowflakes+p_amount,updated_at=now() where user_id=p_user_id and snowflakes+p_amount>=0 returning snowflakes into v_balance;
 else update public.winter_fest_wallets set candy_canes=candy_canes+p_amount,updated_at=now() where user_id=p_user_id and candy_canes+p_amount>=0 returning candy_canes into v_balance; end if;
 if v_balance is null then raise exception 'Korekta spowodowałaby ujemne saldo'; end if;
 insert into public.winter_fest_transactions(event_id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,idempotency_key,metadata) values(v_event,p_user_id,p_currency,p_amount,v_balance,'admin_adjustment','admin',v_admin::text,p_idempotency_key,jsonb_build_object('reason',trim(p_reason)));
 insert into public.winter_fest_audit_log(event_id,actor_id,target_user_id,action,entity_type,entity_id,details) values(v_event,v_admin,p_user_id,'wallet_adjustment','wallet',p_currency,jsonb_build_object('amount',p_amount,'reason',trim(p_reason)));
 return jsonb_build_object('status','adjusted','balance_after',v_balance);
end $$;
revoke all on function public.winter_fest_admin_adjust_wallet(uuid,text,bigint,text,text) from public,anon;
grant execute on function public.winter_fest_admin_adjust_wallet(uuid,text,bigint,text,text) to authenticated;
revoke insert,update,delete on public.winter_fest_transactions,public.winter_fest_inventory,public.winter_fest_item_uses,public.winter_fest_effects,public.winter_fest_activity_sessions,public.winter_fest_activity_votes,public.winter_fest_audit_log from anon,authenticated;
