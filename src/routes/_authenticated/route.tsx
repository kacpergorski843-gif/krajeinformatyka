import { createFileRoute, Outlet, redirect, useLocation, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { meQuery } from "@/lib/api";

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
  const queryClient = useQueryClient();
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
    // Keep the visual handoff brief even when a route's data takes longer.
    // The cover must never remain on screen while waiting for navigation.
    const timer = window.setTimeout(() => setRouteTransition(false), 240);
    return () => window.clearTimeout(timer);
  }, [routeTransition]);

  const mode = useQuery({
    queryKey: ["maintenance_mode"],
    queryFn: async () => {
      // A stalled server-function request must not leave the application in
      // an endless loading state. Timeout is handled as a closed maintenance gate.
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          (async () => {
            // Read the maintenance flag with the authenticated browser client.
            // This avoids an extra server-function/auth-header hop during startup.
            const maintenanceTable = (supabase as any).from("app_maintenance_mode");
            const { data: baseData, error: baseError } = await maintenanceTable
              .select("enabled")
              .eq("id", 1)
              .maybeSingle();
            if (baseError) throw new Error(baseError.message);

            const { data: extendedData, error: extendedError } = await maintenanceTable
              .select("pages, hidden_apps, message_title, message_body")
              .eq("id", 1)
              .maybeSingle();
            const supportsExtendedSettings = !extendedError;

            return {
              enabled: baseData?.enabled === true,
              pages: supportsExtendedSettings && Array.isArray(extendedData?.pages)
                ? extendedData.pages as string[]
                : [],
              hiddenApps: supportsExtendedSettings && Array.isArray(extendedData?.hidden_apps)
                ? extendedData.hidden_apps as string[]
                : [],
              messageTitle: supportsExtendedSettings
                ? extendedData?.message_title || "Ekonomia jest aktualnie w remoncie"
                : "Ekonomia jest aktualnie w remoncie",
              messageBody: supportsExtendedSettings
                ? extendedData?.message_body || "Szykuje się aktualizacja! Po więcej informacji skontaktuj się z informatykiem."
                : "Szykuje się aktualizacja! Po więcej informacji skontaktuj się z informatykiem.",
              supportsExtendedSettings,
            };
          })(),
          new Promise<never>((_, reject) => {
            timeoutId = setTimeout(
              () => reject(new Error("Nie udało się sprawdzić trybu konserwacji.")),
              8_000,
            );
          }),
        ]);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    },
    // Poll the global setting so an active session is gated without a page reload.
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    // Only the main administrator is exempt from maintenance mode.
    enabled: !!me.data && !me.data.isMainAdmin,
    retry: 1,
    retryDelay: 1_000,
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
      "winter_fest_wallets",
      "winter_fest_missions",
      "winter_fest_mission_submissions",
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
            winter_fest_wallets: [["winter_wallet"]],
            winter_fest_missions: [["winter_missions"]],
            winter_fest_mission_submissions: [["winter_submissions"]],
          };

          for (const queryKey of keysByTable[table] ?? []) {
            void queryClient.invalidateQueries({ queryKey });
          }
        },
      );
    }

    // Do not invalidate the entire cache when Realtime connects.
    // Startup warmup already populated these queries; table-specific events
    // above invalidate only the data that actually changed.
    channel = channel.subscribe();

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
  if (me.isPending) {
    return (
      <main className="tactical-bg flex min-h-screen items-center justify-center px-5 py-10">
        <section className="w-full max-w-sm text-center" role="status" aria-live="polite">
          <div className="mx-auto mb-7 grid size-16 place-items-center rounded-2xl border border-primary/30 bg-primary/10">
            <div className="size-7 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
          </div>
          <p className="font-display text-xl font-semibold tracking-tight">Przygotowywanie aplikacji</p>
          <p className="mt-2 text-sm text-muted-foreground">Wczytywanie konta…</p>
          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-secondary" aria-label="Pobieranie danych wszystkich sekcji">
            <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: "72%" }} />
          </div>
          <p className="mt-2 text-xs tabular-nums text-muted-foreground">Przygotowujemy dane przed otwarciem aplikacji</p>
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
  if (me.data && !me.data.countryId && !me.data.isAdmin && location.pathname !== "/panstwo") {
    return <main className="tactical-bg flex min-h-screen items-center justify-center px-5 py-10"><section className="w-full max-w-md text-center"><div className="mx-auto mb-5 size-10 animate-spin rounded-full border-2 border-primary/25 border-t-primary" /><h1 className="font-display text-2xl font-semibold">Oczekiwanie na państwo</h1><p className="mt-3 text-sm text-muted-foreground">Twoje konto oczekuje na zatwierdzenie zgłoszonej nazwy państwa przez administratora. Dostęp do gry zostanie odblokowany po akceptacji.</p></section></main>;
  }

  // A non-main-admin must never enter the app until maintenance status
  // has been checked successfully. Errors fail closed instead of bypassing maintenance.
  if (me.data && !me.data.isMainAdmin && mode.isPending) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-5 py-10">
        <section className="w-full max-w-sm text-center" role="status" aria-live="polite">
          <div className="mx-auto mb-6 size-8 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
          <p className="font-semibold">Sprawdzanie dostępności aplikacji…</p>
        </section>
      </main>
    );
  }
  if (me.data && !me.data.isMainAdmin && mode.isError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-5 py-10">
        <section className="w-full max-w-md text-center">
          <h1 className="font-display text-2xl font-semibold">Nie można potwierdzić dostępności aplikacji</h1>
          <p className="mt-3 text-sm text-muted-foreground">Dostęp pozostaje zablokowany do czasu sprawdzenia trybu konserwacji.</p>
          <Button className="mt-6" onClick={() => { void mode.refetch(); }}>Spróbuj ponownie</Button>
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
