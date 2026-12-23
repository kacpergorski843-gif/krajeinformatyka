alter table public.app_maintenance_mode
  add column if not exists gameplay_lock boolean not null default false;

create or replace function public.gameplay_lock_active()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $fn$
  select coalesce((select gameplay_lock from public.app_maintenance_mode where id = 1), false);
$fn$;

create or replace function public.gameplay_lock_blocks()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $fn$
  select public.gameplay_lock_active()
    and not coalesce(public.has_role(auth.uid(), 'MAIN_ADMIN'::public.app_role), false);
$fn$;

revoke all on function public.gameplay_lock_active() from public, anon;
revoke all on function public.gameplay_lock_blocks() from public, anon;
grant execute on function public.gameplay_lock_active() to authenticated;
grant execute on function public.gameplay_lock_blocks() to authenticated;

do $block$
declare
  r record;
  d text;
  names text[] := array[
    'purchase_aa','purchase_unit',
    'build_in_slot','build_factories_batch','build_mines_batch','upgrade_building_in_slot','demolish_slot',
    'launch_missile','launch_salvo',
    'transfer_resource','transfer_military',
    'market_buy_total','market_cancel_offer','market_create_offer','market_create_offer_total',
    'market_propose','market_propose_total','market_respond_negotiation','market_respond_negotiation_total',
    'market_update_offer_price','market_update_offer_total','market_expire_offers',
    'rename_region','ruler_set_country_flag'
  ];
begin
  for r in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_language l on l.oid = p.prolang
    where n.nspname = 'public'
      and p.proname = any(names)
      and l.lanname = 'plpgsql'
  loop
    d := pg_get_functiondef(r.oid);
    if position('public.gameplay_lock_blocks()' in d) = 0 then
      d := regexp_replace(
        d,
        E'\\mbegin\\M',
        E'begin\n  if public.gameplay_lock_blocks() then\n    raise exception ''Rozgrywka jest tymczasowo zablokowana na czas Winter Fest'';\n  end if;\n',
        'i'
      );
      execute d;
    end if;
  end loop;
end;
$block$;

do $block$
declare
  d text;
begin
  select pg_get_functiondef('public.run_daily_economy(date)'::regprocedure) into d;
  if position('public.gameplay_lock_active()' in d) = 0 then
    d := regexp_replace(
      d,
      E'\\mbegin\\M',
      E'begin\n  if public.gameplay_lock_active() then\n    return jsonb_build_object(''ok'', false, ''reason'', ''gameplay_lock'', ''message'', ''Zwykła gospodarka jest tymczasowo wstrzymana'');\n  end if;\n',
      'i'
    );
    execute d;
  end if;

  select pg_get_functiondef('public.run_bilateral_agreements(date)'::regprocedure) into d;
  if position('public.gameplay_lock_active()' in d) = 0 then
    d := regexp_replace(
      d,
      E'\\mbegin\\M',
      E'begin\n  if public.gameplay_lock_active() then\n    return jsonb_build_object(''completed'', 0, ''skipped'', 0, ''reason'', ''gameplay_lock'');\n  end if;\n',
      'i'
    );
    execute d;
  end if;
end;
$block$;

do $block$
declare
  d text;
begin
  select pg_get_functiondef('public.winter_fest_place_reward(uuid,uuid)'::regprocedure) into d;
  if position('OPL nie można rozmieszczać podczas blokady rozgrywki' in d) = 0 then
    d := replace(
      d,
      $find$if v_inv.item_id in ('gift_reward_opl_5','gift_reward_opl_10') then$find$,
      $repl$if v_inv.item_id in ('gift_reward_opl_5','gift_reward_opl_10') and public.gameplay_lock_active() then raise exception 'OPL nie można rozmieszczać podczas blokady rozgrywki'; end if;
 if v_inv.item_id in ('gift_reward_opl_5','gift_reward_opl_10') then$repl$
    );
    execute d;
  end if;
end;
$block$;

drop policy if exists winter_fest_access_window_restrictive on public.winter_fest_inventory;
create policy winter_fest_access_window_restrictive
  on public.winter_fest_inventory
  as restrictive
  for select
  to authenticated
  using (public.winter_fest_access_allowed() or user_id = (select auth.uid()));

update public.winter_fest_events
set ends_at = '2026-12-31 23:00:00+00'
where id = 'winter_fest_2026';
