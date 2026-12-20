create table if not exists public.app_ui_settings (
  setting_key text primary key,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  constraint app_ui_settings_key_check check (setting_key ~ '^(nav|page)\\.[a-z0-9_-]+$'),
  constraint app_ui_settings_object_check check (jsonb_typeof(settings) = 'object')
);
alter table public.app_ui_settings enable row level security;
drop policy if exists "Authenticated users read app UI settings" on public.app_ui_settings;
create policy "Authenticated users read app UI settings"
on public.app_ui_settings for select to authenticated using (true);
revoke insert, update, delete on public.app_ui_settings from anon, authenticated;
grant select on public.app_ui_settings to authenticated;

insert into public.app_ui_settings(setting_key, settings) values
('nav.panstwo','{"label":"Państwo","visible":true,"sort_order":10}'::jsonb),
('nav.swiat','{"label":"Świat","visible":true,"sort_order":20}'::jsonb),
('nav.regiony','{"label":"Regiony","visible":true,"sort_order":30}'::jsonb),
('nav.arsenal','{"label":"Arsenał","visible":true,"sort_order":40}'::jsonb),
('nav.sklep','{"label":"Sklep","visible":true,"sort_order":50}'::jsonb),
('nav.rynek','{"label":"Rynek","visible":true,"sort_order":60}'::jsonb),
('nav.ranking','{"label":"Ranking","visible":true,"sort_order":70}'::jsonb),
('nav.transfer','{"label":"Transfery","visible":true,"sort_order":80}'::jsonb),
('page.panstwo','{"title":"Państwo","subtitle":""}'::jsonb),
('page.swiat','{"title":"Świat","subtitle":""}'::jsonb),
('page.regiony','{"title":"Regiony","subtitle":""}'::jsonb),
('page.arsenal','{"title":"Arsenał","subtitle":""}'::jsonb),
('page.sklep','{"title":"Sklep","subtitle":""}'::jsonb),
('page.rynek','{"title":"Rynek","subtitle":""}'::jsonb),
('page.ranking','{"title":"Ranking","subtitle":""}'::jsonb),
('page.transfer','{"title":"Transfery","subtitle":""}'::jsonb)
on conflict (setting_key) do nothing;

create or replace function public.admin_save_app_ui_setting(p_setting_key text, p_settings jsonb)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Brak sesji'; end if;
  if not exists (select 1 from public.user_roles where user_id = v_uid and role in ('ADMIN','MAIN_ADMIN')) then
    raise exception 'Brak uprawnień administratora';
  end if;
  if p_setting_key !~ '^(nav|page)\\.[a-z0-9_-]+$' or jsonb_typeof(p_settings) <> 'object' then
    raise exception 'Nieprawidłowa konfiguracja UI';
  end if;
  if p_setting_key like 'nav.%' then
    if length(coalesce(p_settings->>'label','')) not between 1 and 40
       or jsonb_typeof(p_settings->'visible') <> 'boolean'
       or coalesce((p_settings->>'sort_order')::int, -1) not between 0 and 999 then
      raise exception 'Nieprawidłowe ustawienia pozycji menu';
    end if;
  elsif p_setting_key like 'page.%' then
    if length(coalesce(p_settings->>'title','')) not between 1 and 80
       or length(coalesce(p_settings->>'subtitle','')) > 160 then
      raise exception 'Nieprawidłowe ustawienia nagłówka';
    end if;
  end if;
  insert into public.app_ui_settings(setting_key, settings, updated_at, updated_by)
  values (p_setting_key, p_settings, now(), v_uid)
  on conflict (setting_key) do update
  set settings = excluded.settings, updated_at = now(), updated_by = v_uid;
end;
$$;
revoke all on function public.admin_save_app_ui_setting(text,jsonb) from public, anon;
grant execute on function public.admin_save_app_ui_setting(text,jsonb) to authenticated;
