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
import { useEffect, useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

import appCss from "../styles.css?url";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { APP_BUILD_ID } from "@/lib/app-version";

function PwaInstallButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      toast.success("COUNTRY RP zostało zainstalowane.");
    };
    setIsInstalled(
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && (navigator as Navigator & { standalone?: boolean }).standalone === true)
    );
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function installApp() {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === "accepted") setIsInstalled(true);
      return;
    }
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    toast.info("Jak zainstalować COUNTRY RP?", {
      description: isIos
        ? "W Safari wybierz Udostępnij, a następnie Dodaj do ekranu początkowego."
        : "Otwórz menu Chrome (⋮) i wybierz „Zainstaluj aplikację” lub „Dodaj do ekranu głównego”. Jeśli tej opcji nie ma, Chrome jeszcze nie udostępnił instalacji dla tej strony."
    });
  }

  if (isInstalled) return null;
  return (
    <button
      type="button"
      onClick={() => void installApp()}
      className="fixed bottom-4 right-4 z-[100] inline-flex min-h-11 items-center gap-2 rounded-xl border border-primary/50 bg-card px-4 py-3 text-sm font-semibold text-foreground shadow-xl transition-colors hover:bg-accent"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      aria-label="Zainstaluj COUNTRY RP jako aplikację"
    >
      <Download className="size-[18px]" />
      Zainstaluj aplikację
    </button>
  );
}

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
  const diagnostic = formatVisibleError(error);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-3xl text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Nie udało się wczytać strony</h1>
        <p className="mt-2 text-sm text-muted-foreground">Poniżej znajduje się szczegółowy błąd, który pomoże ustalić przyczynę awarii.</p>
        <details open className="mt-6 rounded-lg border border-destructive/40 bg-card p-4 text-left">
          <summary className="cursor-pointer text-sm font-semibold text-destructive">Szczegóły błędu aplikacji</summary>
          <pre className="mt-3 max-h-[50vh] overflow-auto whitespace-pre-wrap break-words text-xs text-foreground" role="alert">{diagnostic}</pre>
          <p className="mt-3 text-xs text-muted-foreground">Wersja aplikacji: {APP_BUILD_ID} · Ścieżka: {typeof window !== "undefined" ? window.location.pathname : "SSR"}</p>
        </details>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button onClick={() => { router.invalidate(); reset(); }} className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Spróbuj ponownie</button>
          <button onClick={() => { void navigator.clipboard?.writeText(diagnostic); }} className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">Kopiuj błąd</button>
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
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=DM+Sans:wght@400;500;600;700&display=swap" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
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
      <body>{children}<Scripts /></body>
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
      <PwaInstallButton />
      <Outlet />
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  );
}
