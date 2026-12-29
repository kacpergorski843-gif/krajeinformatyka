import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  type ErrorComponentProps,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { APP_BUILD_ID } from "@/lib/app-version";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Nie znaleziono strony</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Ta strona nie istnieje lub została przeniesiona.
        </p>
        <div className="mt-6">
          <Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
            Strona główna
          </Link>
        </div>
      </div>
    </div>
  );
}

function formatVisibleError(error: unknown): string {
  const raw = error instanceof Error
    ? [error.name + ": " + error.message, error.stack].filter(Boolean).join("\n")
    : String(error ?? "Nieznany błąd");
  return raw
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [UKRYTO]")
    .replace(/sb_(?:secret|publishable)_[A-Za-z0-9_]+/g, "[KLUCZ SUPABASE UKRYTY]")
    .replace(/([?&](?:access_token|refresh_token|apikey|api_key|token|code)=)[^&\s]+/gi, "$1[UKRYTO]")
    .slice(0, 12000);
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error("[APP_ROUTE_ERROR]", error);
  const router = useRouter();
  const diagnostic = import.meta.env.DEV ? formatVisibleError(error) : null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-3xl text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Nie udało się wczytać strony</h1>
        <p className="mt-2 text-sm text-muted-foreground">Wystąpił nieoczekiwany błąd. Spróbuj ponownie lub wróć później.</p>
        {diagnostic ? (
          <details open className="mt-6 rounded-lg border border-destructive/40 bg-card p-4 text-left">
            <summary className="cursor-pointer text-sm font-semibold text-destructive">Szczegóły błędu aplikacji (tryb deweloperski)</summary>
            <pre className="mt-3 max-h-[50vh] overflow-auto whitespace-pre-wrap break-words text-xs text-foreground" role="alert">{diagnostic}</pre>
            <p className="mt-3 text-xs text-muted-foreground">Wersja aplikacji: {APP_BUILD_ID} · Ścieżka: {typeof window !== "undefined" ? window.location.pathname : "SSR"}</p>
          </details>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button onClick={() => { router.invalidate(); reset(); }} className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Spróbuj ponownie</button>
          {diagnostic ? <button onClick={() => { void navigator.clipboard?.writeText(diagnostic); }} className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">Kopiuj błąd</button> : null}
          <a href="/" className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">Strona główna</a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Sztab — zarządzanie państwem i ekonomią" },
      { name: "description", content: "Panel dowodzenia do roleplayu państwowego: budżet, surowce, regiony, wojsko i ranking państw." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#080F1C" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400..700&family=Space+Grotesk:wght@500..700&display=swap" },
      { rel: "icon", href: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/07/79/51/0779510a-d653-2d00-2454-ff423b25fb20/19UMGIM78833.rgb.jpg/300x300bb.jpg", type: "image/jpeg" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pl" className="dark">
      <head><HeadContent /></head>
      <body>
        {children}
        <script
          type="module"
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon='{"token":"cb7f2f69f6174782b1f134c05d91a46a"}'
        />
        <Scripts />
      </body>
    </html>
  );
}

function AppVersionSync() {
  useEffect(() => {
    let disposed = false;

    const checkForUpdate = async () => {
      if (disposed || document.visibilityState !== "visible") return;

      try {
        const response = await fetch("/api/app-version", {
          cache: "no-store",
          headers: { "cache-control": "no-cache" },
        });
        if (!response.ok) return;

        const payload: { version?: string } = await response.json();
        const latestVersion = payload.version;
        if (!latestVersion || latestVersion === APP_BUILD_ID) {
          if (latestVersion === APP_BUILD_ID) {
            sessionStorage.removeItem("app-version-reload-target");
          }
          return;
        }

        const reloadTarget = `${APP_BUILD_ID}:${latestVersion}`;
        if (sessionStorage.getItem("app-version-reload-target") === reloadTarget) return;

        sessionStorage.setItem("app-version-reload-target", reloadTarget);
        window.location.reload();
      } catch {
        // A temporary network failure must not interrupt the current session.
      }
    };

    void checkForUpdate();
    const intervalId = window.setInterval(() => void checkForUpdate(), 60_000);
    document.addEventListener("visibilitychange", checkForUpdate);

    return () => {
      disposed = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", checkForUpdate);
    };
  }, []);

  return null;
}

function AuthSync() {
  const router = useRouter();
  const queryClient = useQueryClient();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event === "USER_UPDATED") {
        void queryClient.invalidateQueries({ queryKey: ["me"] });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);
  return null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <AuthSync />
      <AppVersionSync />
      <div className="holiday-snow-overlay holiday-snow-overlay-global" aria-hidden="true" />
      <Outlet />
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  );
}
