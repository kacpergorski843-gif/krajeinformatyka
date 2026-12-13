-- Restrict the derived AA synchronization helper to trusted backend execution.
-- It is called internally by SECURITY DEFINER admin functions; it is not a
-- player-facing RPC and has no caller ownership check of its own.
REVOKE ALL ON FUNCTION public.sync_country_aa(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_country_aa(uuid)
  TO service_role;

NOTIFY pgrst, 'reload schema';
