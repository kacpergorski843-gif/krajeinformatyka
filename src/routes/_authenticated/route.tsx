import { createFileRoute, Outlet, redirect, useLocation, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { countriesQuery, economyBonusQuery, marketOffersQuery, marketMyOffersQuery, marketNegotiationsQuery, marketSalesQuery, marketAuditEventsQuery, marketPriceHistoryQuery, occupiedRegionsQuery, publicCountriesQuery, publicCountryQuery, publicRankingQuery, regionAaQuery, regionOccupationsQuery, regionsQuery, shopQuery, transactionsQuery, agreementsQuery, transferRegionsQuery, allRegionOptionsQuery, allRegionsQuery, adminStrikesQuery, adminActiveRegionOccupationsQuery, adminUsersQuery, activeIncomeBonusesQuery, adminActionsQuery, economyRunsQuery, adminShopQuery, strikesQuery, meQuery } from "@/lib/api";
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
  const [routeTransition, setRouteTransition] = useState(false);

  useEffect(() => {
    const beginTransition = () => setRouteTransition(true);
    window.addEventListener("app-route-transition", beginTransition);
    return () => window.removeEventListener("app-route-transition", beginTransition);
  }, []);

  useEffect(() => {
    if (!routeTransition) return;
    const timer = window.setTimeout(() => setRouteTransition(false), 180);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  useEffect(() => {
    if (!routeTransition) return;
    const fallback = window.setTimeout(() => setRouteTransition(false), 1800);
    return () => window.clearTimeout(fallback);
  }, [routeTransition]);
  const queryClient = useQueryClient();
  const getMode = useServerFn(getMaintenanceMode);

  const [startupProgress, setStartupProgress] = useState(0);
  const [startupReady, setStartupReady] = useState(false);

  // Keep the startup screen visible until the initial data set has settled.
  // Requests are deliberately grouped so the first screen is not competing
  // with every secondary section at once.
  useEffect(() => {
    const player = me.data;
    if (!player) {
      setStartupReady(false);
      setStartupProgress(0);
      return;
    }
    let cancelled = false;
    const id = player.countryId;
    const batches = [
      [
        () => queryClient.prefetchQuery(countriesQuery),
        () => queryClient.prefetchQuery(publicCountriesQuery),
        () => queryClient.prefetchQuery(publicRankingQuery),
        () => queryClient.prefetchQuery(shopQuery),
        () => queryClient.prefetchQuery(agreementsQuery),
        () => queryClient.prefetchQuery(marketOffersQuery),
        () => queryClient.prefetchQuery(marketNegotiationsQuery),
        () => queryClient.prefetchQuery(marketSalesQuery),
        () => queryClient.prefetchQuery(marketAuditEventsQuery),
        () => queryClient.prefetchQuery(marketPriceHistoryQuery),
        () => queryClient.prefetchQuery(allRegionOptionsQuery),
        () => queryClient.prefetchQuery(allRegionsQuery),
      ],
      [
        ...(id ? [
          () => queryClient.prefetchQuery(economyBonusQuery(id)),
          () => queryClient.prefetchQuery(transactionsQuery(id, 50)),
          () => queryClient.prefetchQuery(regionOccupationsQuery(id)),
          () => queryClient.prefetchQuery(publicCountryQuery(id)),
          () => queryClient.prefetchQuery(regionsQuery(id)),
          () => queryClient.prefetchQuery(regionAaQuery(id)),
          () => queryClient.prefetchQuery(occupiedRegionsQuery(id)),
          () => queryClient.prefetchQuery(transferRegionsQuery(id)),
          () => queryClient.prefetchQuery(strikesQuery(id)),
          () => queryClient.prefetchQuery(marketMyOffersQuery(id)),
        ] : []),
      ],
      ...(player.isAdmin ? [[
        () => queryClient.prefetchQuery(adminActiveRegionOccupationsQuery()),
        () => queryClient.prefetchQuery(adminStrikesQuery),
        () => queryClient.prefetchQuery(adminUsersQuery),
        () => queryClient.prefetchQuery(activeIncomeBonusesQuery),
        () => queryClient.prefetchQuery(adminActionsQuery),
        () => queryClient.prefetchQuery(economyRunsQuery),
        () => queryClient.prefetchQuery(adminShopQuery),
      ]] : []),
    ];
    setStartupReady(false);
    setStartupProgress(0);
    const load = async () => {
      let completed = 0;
      const total = batches.reduce((sum, batch) => sum + batch.length, 0);
      for (const batch of batches) {
        if (cancelled) return;
        await Promise.allSettled(batch.map((request) => request()));
        completed += batch.length;
        if (!cancelled) setStartupProgress(Math.round((completed / total) * 100));
      }
      if (!cancelled) setStartupReady(true);
    };
    void load();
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
  if (me.isPending || (me.data && (!startupReady || (!me.data.isMainAdmin && mode.isPending)))) {
    return (
      <main className="tactical-bg flex min-h-screen items-center justify-center px-5 py-10">
        <section className="w-full max-w-sm text-center" role="status" aria-live="polite">
          <div className="mx-auto mb-7 grid size-16 place-items-center rounded-2xl border border-primary/30 bg-primary/10">
            <div className="size-7 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
          </div>
          <p className="font-display text-xl font-semibold tracking-tight">Przygotowywanie aplikacji</p>
          <p className="mt-2 text-sm text-muted-foreground">Ładowanie danych i przygotowywanie widoków…</p>
          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-secondary" aria-label={`Załadowano ${startupProgress}%`}>
            <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${startupProgress}%` }} />
          </div>
          <p className="mt-2 text-xs tabular-nums text-muted-foreground">{startupProgress}%</p>
        </section>
      </main>
    );
  }
  if (me.isError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-5 py-10">
        <section className="text-center">
          <p className="font-semibold">Nie udało się przygotować aplikacji.</p>
          <Button className="mt-4" onClick={() => { void me.refetch(); }}>Spróbuj ponownie</Button>
        </section>
      </main>
    );
  }
  if (me.data?.isMainAdmin || (mode.data?.enabled !== true && !pageDisabled)) return (
    <>
      <Outlet />
      <div className={`route-transition-cover${routeTransition ? " is-active" : ""}`} aria-hidden="true" />
    </>
  );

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
