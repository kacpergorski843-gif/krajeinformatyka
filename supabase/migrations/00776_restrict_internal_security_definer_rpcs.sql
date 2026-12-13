-- Restrict internal SECURITY DEFINER helpers that must never be exposed as player RPCs.
--
-- Migration 0033 granted EXECUTE on every SECURITY DEFINER function to
-- authenticated. Later migrations revoked PUBLIC but did not revoke the
-- explicit authenticated grant. That left these internal helpers callable
-- directly through PostgREST by any signed-in player.
--
-- charge_country accepts a caller-supplied shop_items composite and performs
-- balance/resource deductions without checking country ownership or validating
-- the supplied item against the shop catalogue. It is intended to be called
-- only from validated purchase/build SECURITY DEFINER RPCs.
REVOKE ALL ON FUNCTION public.charge_country(uuid, public.shop_items, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.charge_country(uuid, public.shop_items, integer)
  TO service_role;

-- grant_starter_factories can add three free factories to any supplied country.
-- It is an internal helper for the protected country-creation routines only.
REVOKE ALL ON FUNCTION public.grant_starter_factories(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_starter_factories(uuid)
  TO service_role;

-- PostgreSQL grants EXECUTE on newly-created functions to PUBLIC by default.
-- Remove that default for functions created by the migration role in public,
-- so future SECURITY DEFINER RPCs must receive explicit grants.
DO $$
BEGIN
  EXECUTE format(
    'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC',
    current_user
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
