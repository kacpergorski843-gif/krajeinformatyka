update public.app_maintenance_mode
set gameplay_lock = true,
    updated_at = now()
where id = 1;
