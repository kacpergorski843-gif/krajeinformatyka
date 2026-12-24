import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { Landmark, Globe2, Map, ShoppingCart, Trophy, ShieldHalf, Rocket, LogOut, Menu, X, ArrowRightLeft, Music2, Play, Pause, Volume2, VolumeX, SkipForward } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PwaInstallButton } from "@/components/PwaInstallButton";
import { supabase } from "@/integrations/supabase/client";
import { type Me } from "@/lib/api";
import { getMaintenanceMode } from "@/lib/admin.functions";
import { useServerFn } from "@tanstack/react-start";

const SHOW_NAV_ICONS = false;

let persistentMusicStarted = true;
let persistentMusicPlaying = true;
let persistentMusicMuted = false;
let persistentMusicTrackIndex = 0;

const NAV = [
  { to: "/panstwo", label: "Państwo", icon: Landmark },
  { to: "/swiat", label: "Świat", icon: Globe2 },
  { to: "/regiony", label: "Regiony", icon: Map },
  { to: "/arsenal", label: "Arsenał", icon: Rocket },
  { to: "/sklep", label: "Sklep", icon: ShoppingCart },
  { to: "/rynek", label: "Rynek", icon: ShoppingCart },
  { to: "/ranking", label: "Ranking", icon: Trophy },
  { to: "/transfer", label: "Transfery", icon: ArrowRightLeft },
] as const;


const WINTER_MUSIC_TRACKS = [
  { title: "Jingle Bells", id: "8aW5n_dV8VY" },
  { title: "Last Christmas", id: "E8gmARGvPlI" },
  { title: "Let It Snow!", id: "DnCIQ5t7EJY" },
  { title: "All I Want for Christmas Is You", id: "yXQViqx6GMY" },
  { title: "Rockin' Around the Christmas Tree", id: "TFsZy9t-qDc" },
] as const;

function WinterMusicControls({ started, playing, muted, track, trackIndex, onStart, onToggle, onMute, onNext }: {
  started: boolean; playing: boolean; muted: boolean; track: typeof WINTER_MUSIC_TRACKS[number]; trackIndex: number;
  onStart: () => void; onToggle: () => void; onMute: () => void; onNext: () => void;
}) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-card/80 p-2">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Music2 className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{started ? track.title : "Muzyka Winter Fest"}</p>
        <p className="text-xs text-muted-foreground">{started ? `${trackIndex + 1} / ${WINTER_MUSIC_TRACKS.length} · wersja wokalna` : "Świąteczna muzyka w tle"}</p>
      </div>
      {!started ? (
        <button type="button" onClick={onStart} className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground" aria-label="Włącz muzykę">
          <Play className="size-4" />
        </button>
      ) : (
        <>
          <button type="button" onClick={onToggle} className="flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-muted" aria-label={playing ? "Pauza" : "Odtwórz"}>
            {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
          </button>
          <button type="button" onClick={onMute} className="flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-muted" aria-label={muted ? "Włącz dźwięk" : "Wycisz"}>
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          </button>
          <button type="button" onClick={onNext} className="flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-muted" aria-label="Następny utwór">
            <SkipForward className="size-4" />
          </button>
        </>
      )}
    </div>
  );
}

export function AppShell({ me, title, subtitle, children }: {
  me: Me | null; title: string; subtitle?: string; children: ReactNode;
}) {
  const router = useRouter();
  const location = useLocation();
  const queryClient = useQueryClient();
  const isSectionLoading = useIsFetching() > 0;
  const uiSettings = useQuery({
    queryKey: ["app_ui_settings"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("app_ui_settings").select("setting_key,settings");
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((row: { setting_key: string; settings: Record<string, unknown> }) => [row.setting_key, row.settings]));
    },
    staleTime: 60_000,
  });
  const [musicStarted, setMusicStarted] = useState(persistentMusicStarted);
  const [musicPlaying, setMusicPlaying] = useState(persistentMusicPlaying);
  const [musicMuted, setMusicMuted] = useState(persistentMusicMuted);
  const [musicTrackIndex, setMusicTrackIndex] = useState(persistentMusicTrackIndex);
  const musicTrack = WINTER_MUSIC_TRACKS[musicTrackIndex];
  const sendMusicCommand = (func: string) => {
    const frame = document.querySelector<HTMLIFrameElement>("[data-winter-music-player]");
    frame?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "https://www.youtube-nocookie.com");
  };
  useEffect(() => {
    persistentMusicStarted = musicStarted;
    persistentMusicPlaying = musicPlaying;
    persistentMusicMuted = musicMuted;
    persistentMusicTrackIndex = musicTrackIndex;
  }, [musicStarted, musicPlaying, musicMuted, musicTrackIndex]);
  useEffect(() => {
    if (!musicStarted) return;
    let frame = document.querySelector<HTMLIFrameElement>("[data-winter-music-player]");
    if (!frame) {
      frame = document.createElement("iframe");
      frame.dataset.winterMusicPlayer = "true";
      frame.title = `Muzyka — ${musicTrack.title}`;
      frame.className = "pointer-events-none fixed h-px w-px opacity-0";
      frame.allow = "autoplay; encrypted-media";
      frame.src = `https://www.youtube-nocookie.com/embed/${musicTrack.id}?autoplay=1&controls=0&disablekb=1&playsinline=1&enablejsapi=1`;
      frame.dataset.trackId = musicTrack.id;
      document.body.appendChild(frame);
    } else if (frame.dataset.trackId !== musicTrack.id) {
      frame.title = `Muzyka — ${musicTrack.title}`;
      frame.dataset.trackId = musicTrack.id;
      frame.src = `https://www.youtube-nocookie.com/embed/${musicTrack.id}?autoplay=1&controls=0&disablekb=1&playsinline=1&enablejsapi=1`;
    }
  }, [musicStarted, musicTrack.id, musicTrack.title]);
  useEffect(() => {
    if (musicStarted) sendMusicCommand(musicMuted ? "mute" : "unMute");
  }, [musicMuted, musicStarted]);
  useEffect(() => {
    if (musicStarted) sendMusicCommand(musicPlaying ? "playVideo" : "pauseVideo");
  }, [musicPlaying, musicStarted]);
  const startMusic = () => { persistentMusicStarted = true; persistentMusicPlaying = true; setMusicStarted(true); setMusicPlaying(true); };
  const nextMusicTrack = () => {
    setMusicTrackIndex((index) => {
      const next = (index + 1) % WINTER_MUSIC_TRACKS.length;
      persistentMusicTrackIndex = next;
      return next;
    });
    persistentMusicPlaying = true;
    setMusicPlaying(true);
  };
  const musicControls = <WinterMusicControls
    started={musicStarted} playing={musicPlaying} muted={musicMuted} track={musicTrack} trackIndex={musicTrackIndex}
    onStart={startMusic} onToggle={() => setMusicPlaying((value) => !value)}
    onMute={() => setMusicMuted((value) => !value)} onNext={nextMusicTrack}
  />;
  const [confirmOut, setConfirmOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const winterFestAccess = useQuery({
    queryKey: ["winter_fest_access_allowed"],
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("winter_fest_access_allowed");
      if (error) throw error;
      return data === true;
    },
    staleTime: 0,
    refetchInterval: 15_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    enabled: !!me,
  });
  useEffect(() => {
    if (!me?.userId) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_grant_christmas_visit_reward");
      if (error) {
        console.error("Winter Fest Christmas visit reward:", error.message);
        return;
      }
      if (!cancelled && data?.status === "granted") {
        await queryClient.invalidateQueries({ queryKey: ["winter_inventory"] });
      }
    })();
    return () => { cancelled = true; };
  }, [me?.userId, queryClient]);

  const [winterFestDeadlinePassed, setWinterFestDeadlinePassed] = useState(Date.now() >= Date.parse("2026-12-31T23:00:00.000Z"));
  useEffect(() => {
    if (winterFestDeadlinePassed) return;
    const timeout = window.setTimeout(
      () => setWinterFestDeadlinePassed(true),
      Math.max(0, Date.parse("2026-12-31T23:00:00.000Z") - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [winterFestDeadlinePassed]);
  const winterFestEnded = winterFestDeadlinePassed || winterFestAccess.data !== true;
  const getMode = useServerFn(getMaintenanceMode);
  const maintenanceMode = useQuery({
    queryKey: ["maintenance_mode"],
    queryFn: () => getMode(),
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    enabled: !!me && !me.isMainAdmin,
  });

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  }

  const hiddenApps = me?.isMainAdmin ? [] : (maintenanceMode.data?.hiddenApps ?? []);
  const visibleNav = NAV
    .map((item) => {
      const key = `nav.${item.to.slice(1)}`;
      const setting = uiSettings.data?.[key];
      return { ...item, label: typeof setting?.label === "string" ? setting.label : item.label, visible: setting?.visible !== false, sortOrder: typeof setting?.sort_order === "number" ? setting.sort_order : NAV.indexOf(item) * 10 };
    })
    .filter((item) => item.visible && !hiddenApps.includes(item.to))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const winterFestInventoryVisible = winterFestDeadlinePassed || winterFestAccess.data === false;
  const items = [
    ...visibleNav,
    ...(me?.isAdmin ? [{ to: "/admin", label: "Administracja", icon: ShieldHalf } as const] : []),
    ...(!winterFestEnded || me?.isMainAdmin ? [{ to: "/winter-fest", label: "Winter Fest", icon: Trophy, winterFest: true }] : []),
    ...(winterFestInventoryVisible ? [{ to: "/winter-fest", search: { inventory: "1" }, label: "Ekwipunek", icon: ShoppingCart }] : []),
  ];


  const pageKeyByPath: Record<string, string> = { "/panstwo": "panstwo", "/swiat": "swiat", "/regiony": "regiony", "/arsenal": "arsenal", "/sklep": "sklep", "/rynek": "rynek", "/ranking": "ranking", "/transfer": "transfer" };
  const pageSetting = uiSettings.data?.[`page.${pageKeyByPath[location.pathname] ?? ""}`];
  const displayTitle = typeof pageSetting?.title === "string" ? pageSetting.title : title;
  const displaySubtitle = typeof pageSetting?.subtitle === "string" ? pageSetting.subtitle : subtitle;
  const isInMaintenance = (path: string) => me?.isMainAdmin !== true && (
    maintenanceMode.data?.enabled === true ||
    maintenanceMode.data?.pages.includes(path) === true ||
    (path === "/swiat" && maintenanceMode.data?.pages.includes("/swiat/$id") === true)
  );
  const nav = (mobile = false) => (
    <div className={mobile ? "grid gap-1" : "space-y-1"}>
      {items.map((item) => {
        const disabled = isInMaintenance(item.to);
        const content = (
          <>
            {SHOW_NAV_ICONS ? <item.icon className="size-[18px] shrink-0" strokeWidth={1.8} /> : null}
            <span className="truncate">{item.label}</span>
          </>
        );

        const itemKey = item.to + ("search" in item ? "?inventory=1" : "");
        return disabled ? (
          <div
            key={itemKey}
            aria-disabled="true"
            className="nav-item pointer-events-none cursor-not-allowed select-none opacity-40 grayscale"
          >
            {content}
          </div>
        ) : (
          <Link
            key={itemKey}
            to={item.to}
            search={"search" in item ? item.search : undefined}
            onClick={() => { window.dispatchEvent(new Event("app-route-transition")); if (mobile) setMobileOpen(false); }}
            activeProps={{ className: "nav-active" }}
            className={`nav-item${"winterFest" in item && item.winterFest ? " winter-fest-nav-item" : ""}`}
          >
            {content}
          </Link>
        );
      })}
    </div>
  );

  return <div className="app-shell tactical-bg min-h-screen">
    <div className="relative z-[1] mx-auto flex min-h-screen w-full max-w-[1440px]">
      <aside className="sidebar hidden w-[17rem] shrink-0 lg:flex">
        <div className="sticky top-0 flex h-screen w-full flex-col px-5 py-6">
          <div className="command-section">{nav()}</div>
          <div className="mt-3">{musicControls}</div>
          <div className="mt-3"><PwaInstallButton /></div>
          <div className="mt-auto space-y-2">
            <button type="button" onClick={() => setConfirmOut(true)} className="nav-item w-full"><LogOut className="size-[18px]" /> Wyloguj</button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-10 lg:py-8">
        <header className="page-header command-header">
          <div className="min-w-0 flex-1">
            <h1 className="page-title truncate">{displayTitle}</h1>
            {displaySubtitle ? <p className="mt-1 truncate text-xs text-muted-foreground">{displaySubtitle}</p> : null}
          </div>
        </header>
        <div className="content-area relative">
          {isSectionLoading ? (
            <div className="absolute inset-0 z-30 flex min-h-48 items-start justify-center rounded-2xl bg-background/75 pt-16 backdrop-blur-[2px]" role="status" aria-live="polite">
              <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-card/95 px-4 py-3 shadow-sm">
                <span className="size-5 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
                <span className="text-sm text-muted-foreground">Ładowanie sekcji…</span>
              </div>
            </div>
          ) : null}
          {children}
        </div>
      </main>
    </div>
    <button className="mobile-menu-button lg:hidden" style={{ top: "auto", bottom: "max(1rem, env(safe-area-inset-bottom))" }} onClick={() => setMobileOpen(true)} aria-label="Otwórz menu" aria-expanded={mobileOpen}><Menu className="size-5" /></button>
    {mobileOpen ? <div className="mobile-drawer-backdrop lg:hidden" role="presentation" onClick={() => setMobileOpen(false)}>
      <aside className="mobile-drawer flex flex-col" role="dialog" aria-modal="true" aria-label="Menu nawigacji" onClick={(e) => e.stopPropagation()}>
        <button className="ml-auto mb-4 block" onClick={() => setMobileOpen(false)} aria-label="Zamknij menu"><X className="size-5"/></button>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {nav(true)}
          <div className="mt-3">{musicControls}</div>
          <div className="mt-3"><PwaInstallButton /></div>
        </div>
        <div className="mt-auto space-y-2 border-t border-border pt-4">
          <button type="button" onClick={() => { setMobileOpen(false); setConfirmOut(true); }} className="nav-item w-full">
            <LogOut className="size-[18px]" /> Wyloguj
          </button>
        </div>
      </aside>
    </div> : null}
    <Dialog open={confirmOut} onOpenChange={setConfirmOut}><DialogContent className="admin-dialog">
      <DialogHeader><DialogTitle>Wylogować się?</DialogTitle><DialogDescription>Zamkniesz bieżącą sesję dowodzenia. Dane gry pozostają bez zmian.</DialogDescription></DialogHeader>
      <div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={() => setConfirmOut(false)}>Anuluj</Button>
      <Button variant="destructive" className="flex-1" onClick={() => { setConfirmOut(false); void signOut(); }}>Wyloguj</Button></div>
    </DialogContent></Dialog>
  </div>;
}
