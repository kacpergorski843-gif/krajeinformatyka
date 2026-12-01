ALTER TABLE public.app_maintenance_mode
ADD COLUMN IF NOT EXISTS hidden_apps text[] NOT NULL DEFAULT '{}'::text[];