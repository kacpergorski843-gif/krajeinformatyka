-- Allow the main administrator to completely hide the player-facing site during global maintenance.
alter table public.app_maintenance_mode
  add column if not exists hide_site boolean not null default false;
