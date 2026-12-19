import { createFileRoute, Outlet, redirect, useLocation, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { countriesQuery, economyBonusQuery, marketOffersQuery, occupiedRegionsQuery, publicCountriesQuery, publicCountryQuery, regionOccupationsQuery, regionsQuery, shopQuery, transactionsQuery, meQuery } from "@/lib/api";
import { getMaintenanceMode } from "@/lib/admin.functions";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { startPlayerActivity } from "@/lib/player-activity";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();
  const me = useQuery(meQuery);
  const location = useLocation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const getMode = useServerFn(getMaintenanceMode);

  // This authenticated layout stays mounted across page changes. Warm each
  // section once per session, in small batches, so startup requests do not
  // compete with the page currently being displayed.
  useEffect(() => {
    const player = me.data;
    if (!player) return;
    let cancelled = false;
    const warmSections = async () => {
      const id = player.countryId;
      const batches = [
        () => Promise.all([
          queryClient.prefetchQuery(countriesQuery),
          queryClient.prefetchQuery(economyBonusQuery(id)),
          queryClient.prefetchQuery(transactionsQuery(id ?? null, 50)),
          queryClient.prefetchQuery(regionOccupationsQuery(id)),
          queryClient.prefetchQuery(publicCountriesQuery),
          ...(id ? [queryClient.prefetchQuery(publicCountryQuery(id)), queryClient.prefetchQuery(regionsQuery(id))] : []),
        ]),
        () => Promise.all([
          queryClient.prefetchQuery(shopQuery),
          queryClient.prefetchQuery(regionsQuery(id)),
          queryClient.prefetchQuery(occupiedRegionsQuery(id)),
        ]),
        () => queryClient.prefetchQuery(marketOffersQuery),
      ];
      for (const loadBatch of batches) {
        if (cancelled) return;
        await loadBatch().catch(() => undefined);
        await new Promise((resolve) => window.setTimeout(resolve, 120));
      }
    };
    void warmSections();
    return () => { cancelled = true; };
  }, [me.data?.userId, me.data?.countryId, queryClient]);
  const mode = useQuery({
    queryKey: ["maintenance_mode"],
    queryFn: () => getMode(),
    // Poll the global setting so an active session is gated without a page reload.
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    // Only the main administrator is exempt from maintenance mode.
    enabled: !!me.data && !me.data.isMainAdmin,
    retry: 1,
  });

  useEffect(() => {
    if (!me.data) return;

    // One authenticated Realtime channel keeps every open game session in sync.
    // The payload is intentionally ignored; React Query reloads through existing RLS-protected queries.
    const realtimeTables = [
      "admin_actions",
      "app_maintenance_mode",
      "bilateral_agreement_runs",
      "bilateral_agreements",
      "countries",
      "country_suggestions",
      "economy_bonuses",
      "economy_runs",
      "market_negotiations",
      "market_offers",
      "market_sales",
      "missile_strikes",
      "profiles",
      "region_occupations",
      "region_slots",
      "regions",
      "shop_items",
      "transactions",
      "user_roles",
    ] as const;

    let channel = supabase.channel("authenticated-game-realtime");
    for (const table of realtimeTables) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          // Refresh only data that depends on the changed table. A global
          // invalidation caused every visible page query to hit Supabase.
          const keysByTable: Record<string, readonly (readonly unknown[])[]> = {
            admin_actions: [["admin_actions"]],
            app_maintenance_mode: [["maintenance_mode"]],
            bilateral_agreement_runs: [["bilateral_agreements"], ["admin_actions"]],
            bilateral_agreements: [["bilateral_agreements"], ["admin_actions"]],
            countries: [["country_stats"], ["public_countries"], ["public_country"], ["public_ranking"]],
            country_suggestions: [["my_country_suggestions"], ["admin_country_suggestions"]],
            economy_bonuses: [["economy_bonus"], ["active_income_bonuses"]],
            economy_runs: [["country_stats"], ["public_countries"], ["public_country"], ["public_ranking"]],
            market_negotiations: [["market"]],
            market_offers: [["market"]],
            market_sales: [["market"]],
            missile_strikes: [["missile_strikes"], ["incoming_strikes"], ["country_stats"]],
            profiles: [["me"], ["admin_users"]],
            region_occupations: [["region_occupations"], ["admin_active_region_occupations"], ["country_stats"], ["public_countries"]],
            region_slots: [["regions"], ["region_aa"], ["transfer_regions"], ["country_stats"], ["public_countries"]],
            regions: [["regions"], ["region_aa"], ["transfer_regions"], ["region_occupations"], ["country_stats"], ["public_countries"]],
            shop_items: [["shop_items"], ["admin_shop_items"]],
            transactions: [["transactions"]],
            user_roles: [["me"], ["admin_users"]],
          };

          for (const queryKey of keysByTable[table] ?? []) {
            void queryClient.invalidateQueries({ queryKey });
          }
        },
      );
    }

    channel = channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        // Mark cached data stale without triggering a burst of simultaneous
        // requests; normal route queries will refresh data when needed.
        void queryClient.invalidateQueries({ refetchType: "none" });
      }
    });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [me.data?.userId, queryClient]);

  useEffect(() => {
    // The existing route guard already validated this user, even on a hard reload.
    // No second session read/listener can race a sign-out or deadlock auth refresh.
    return startPlayerActivity({
      record: () => supabase.rpc("record_player_activity"),
      document,
      window,
      onError: (error) => console.warn("Nie udało się zapisać aktywności gracza", error),
    });
  }, [user.id]);

  const maintenancePath = location.pathname.startsWith("/swiat/")
    ? "/swiat/$id"
    : location.pathname;
  const pageDisabled = mode.data?.pages.includes(maintenancePath) === true;
  if (me.data?.isMainAdmin || (mode.data?.enabled !== true && !pageDisabled)) return <Outlet />;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-10">
      <section className="w-full max-w-md text-center">
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          {mode.data?.messageTitle || "Ekonomia jest aktualnie w remoncie"}
        </h1>
        <p className="mx-auto mt-3 max-w-sm whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
          {mode.data?.messageBody || "Szykuje się aktualizacja! Po więcej informacji skontaktuj się z informatykiem."}
        </p>
        <Button variant="outline" className="mt-6" onClick={() => {
          if (window.history.length > 1) router.history.back();
          else void router.navigate({ to: "/panstwo" });
        }}>
          <ArrowLeft className="mr-2 size-4" /> Wróć
        </Button>
      </section>
    </main>
  );
}
