import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { meQuery } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/winter-fest")({ component: WinterFest });

type Tab = "home" | "shop" | "ranking" | "admin";
type Mission = { id: string; title: string; description: string; mission_type: "daily" | "permanent"; verification: "automatic" | "admin"; snowflakes_reward: number; candy_reward: number };
type Submission = { id: string; user_id: string; mission_id: string; mission_date: string | null; proof: string; status: string; created_at: string; review_note: string };

const shopItems = [
  { id: "rocket", name: "Rakieta renifer", price: "500", currency: "Laski cukrowe", description: "Wybór trzech budynków przeciwnika. Szczegóły użycia do dopracowania." },
  { id: "sleigh", name: "Sanie Świętego Mikołaja", price: "1000", currency: "Laski cukrowe", description: "+30% zarobków przez 3 dni." },
  { id: "elf", name: "Elf", price: "500", currency: "Laski cukrowe", description: "+1 głos w wojnie. Maksymalnie 5 na wojnę." },
  { id: "gift", name: "Worek prezentów", price: "1500", currency: "Laski cukrowe", description: "Losowy przedmiot. Szanse zostaną ustalone przez administratora." },
  { id: "fort", name: "Fort śnieżny", price: "5000", currency: "Płatki śniegu", description: "Ochrona kraju po spełnieniu warunków eventu." },
];

function WinterFest() {
  const { data: me } = useQuery(meQuery);
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("home");
  const [proofs, setProofs] = useState<Record<string, string>>({});
  const wallet = useQuery({
    queryKey: ["winter_wallet", me?.userId],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("winter_fest_wallets").select("snowflakes,candy_canes").eq("user_id", me!.userId).maybeSingle();
      if (error) throw error;
      return data ?? { snowflakes: 0, candy_canes: 0 };
    },
  });
  const missions = useQuery({
    queryKey: ["winter_missions"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("winter_fest_missions").select("id,title,description,mission_type,verification,snowflakes_reward,candy_reward").eq("active", true).order("mission_type").order("title");
      if (error) throw error;
      return (data ?? []) as Mission[];
    },
  });
  const submissions = useQuery({
    queryKey: ["winter_submissions", me?.userId, me?.isAdmin],
    enabled: !!me,
    queryFn: async () => {
      let query = (supabase as any).from("winter_fest_mission_submissions").select("id,user_id,mission_id,mission_date,proof,status,created_at,review_note").order("created_at", { ascending: false }).limit(100);
      if (!me!.isAdmin) query = query.eq("user_id", me!.userId);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Submission[];
    },
  });
  const refresh = async () => Promise.all([
    qc.invalidateQueries({ queryKey: ["winter_wallet"] }),
    qc.invalidateQueries({ queryKey: ["winter_submissions"] }),
  ]);
  const daily = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).rpc("winter_fest_claim_daily");
      if (error) throw error;
    },
    onSuccess: async () => { toast.success("Odebrano Daily: 50 ❄️ i 10 lasek cukrowych"); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const submit = useMutation({
    mutationFn: async (mission: Mission) => {
      const { error } = await (supabase as any).rpc("winter_fest_submit_mission", { p_mission_id: mission.id, p_proof: proofs[mission.id] ?? "" });
      if (error) throw error;
    },
    onSuccess: async (_, mission) => { toast.success("Zgłoszenie wysłane do administracji"); setProofs((p) => ({ ...p, [mission.id]: "" })); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const automatic = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).rpc("winter_fest_complete_fortification_mission");
      if (error) throw error;
    },
    onSuccess: async () => { toast.success("Misja zaliczona — nagroda przyznana"); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const review = useMutation({
    mutationFn: async ({ id, approve }: { id: string; approve: boolean }) => {
      const { error } = await (supabase as any).rpc("winter_fest_review_submission", { p_submission_id: id, p_approve: approve, p_note: "" });
      if (error) throw error;
    },
    onSuccess: async (_, v) => { toast.success(v.approve ? "Zgłoszenie zaakceptowane" : "Zgłoszenie odrzucone"); await refresh(); },
    onError: (e) => toast.error(e.message),
  });

  const ownSubmissions = submissions.data ?? [];
  const dailyMissions = (missions.data ?? []).filter((m) => m.mission_type === "daily");
  const permanentMissions = (missions.data ?? []).filter((m) => m.mission_type === "permanent");
  const warsawDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const dailyMission = me?.countryId && dailyMissions.length
    ? dailyMissions[[...(me.countryId + ":" + warsawDate)].reduce((hash, char) => (Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0), 2166136261) % dailyMissions.length]
    : undefined;
  const hasSubmitted = (mission: Mission) => ownSubmissions.some((s) => s.user_id === me?.userId && s.mission_id === mission.id && (mission.mission_type === "permanent" || s.mission_date === new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Warsaw" })));
  const missionCard = (m: Mission) => (
    <article key={m.id} className="rounded-2xl border border-border/70 bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h3 className="font-semibold">{m.title}</h3><p className="mt-1 text-sm text-muted-foreground">{m.description}</p></div>
        <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs">{m.verification === "automatic" ? "Automatyczna" : "Akceptacja admina"}</span>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Nagroda: {m.snowflakes_reward} ❄️ · {m.candy_reward} <img src="/winter-candy.svg" alt="" aria-hidden="true" className="inline-block h-4 w-4 align-[-3px]" /></p>
      {m.verification === "automatic" ? (
        <Button className="mt-3" size="sm" onClick={() => automatic.mutate()} disabled={automatic.isPending}>Sprawdź i odbierz</Button>
      ) : hasSubmitted(m) ? (
        <p className="mt-3 text-sm text-muted-foreground">Zgłoszenie wysłane lub rozpatrzone.</p>
      ) : (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input value={proofs[m.id] ?? ""} onChange={(e) => setProofs((p) => ({ ...p, [m.id]: e.target.value }))} placeholder="Opisz wykonanie / dodaj dowód" />
          <Button size="sm" onClick={() => submit.mutate(m)} disabled={submit.isPending || (proofs[m.id] ?? "").trim().length < 3}>Wyślij do akceptacji</Button>
        </div>
      )}
    </article>
  );
  const submissionList = (admin: boolean) => {
    const rows = ownSubmissions.filter((s) => admin ? s.status === "pending" : true);
    return <div className="space-y-2">{rows.map((s) => {
      const mission = missions.data?.find((m) => m.id === s.mission_id);
      return <div key={s.id} className="rounded-xl border border-border/70 bg-card p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{mission?.title ?? s.mission_id}</p><p className="mt-1 text-sm text-muted-foreground">{s.proof}</p></div><span className="text-xs text-muted-foreground">{s.status === "pending" ? "Oczekuje" : s.status === "approved" ? "Zaakceptowano" : "Odrzucono"}</span></div>
        {admin && s.status === "pending" ? <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => review.mutate({ id: s.id, approve: true })} disabled={review.isPending}>Akceptuj</Button><Button size="sm" variant="outline" onClick={() => review.mutate({ id: s.id, approve: false })} disabled={review.isPending}>Odrzuć</Button></div> : null}
      </div>;
    })}{!rows.length ? <p className="text-sm text-muted-foreground">Brak zgłoszeń.</p> : null}</div>;
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "home", label: "Start" }, { id: "shop", label: "Sklep" }, { id: "ranking", label: "Ranking" },
    ...(me?.isAdmin ? [{ id: "admin" as const, label: "Admin" }] : []),
  ];

  return <AppShell me={me ?? null} title="Winter Fest">
    <section aria-label="Winter Fest" className="space-y-5 pb-24">
      <nav aria-label="Sekcje Winter Fest" className="sticky top-0 z-20 -mx-1 flex gap-1 overflow-x-auto rounded-xl border border-border/70 bg-background/95 p-1 backdrop-blur">
        {tabs.map((item) => <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-current={tab === item.id ? "page" : undefined} className={`min-h-10 shrink-0 rounded-lg px-4 text-sm font-medium transition-colors ${tab === item.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>{item.label}</button>)}
      </nav>

      {tab === "home" ? <div className="space-y-5">
        <div className="overflow-hidden rounded-2xl border border-border/70 bg-card p-5 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-muted-foreground">Wydarzenie świąteczne</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Winter Fest</h2>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">Zbieraj świąteczne waluty, wykonuj misje i zdobywaj wyjątkowe przedmioty. Event trwa do 31 grudnia 2026.</p>
          <div className="mt-5 flex flex-wrap gap-2"><Button onClick={() => document.getElementById("winter-daily-mission")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Dzisiejsza misja</Button><Button variant="outline" onClick={() => setTab("shop")}>Otwórz sklep</Button></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-border/70 bg-card p-4"><p className="text-sm text-muted-foreground">Płatki śniegu</p><p className="mt-1 text-2xl font-semibold tabular-nums">{Number(wallet.data?.snowflakes ?? 0).toLocaleString("pl-PL")} ❄️</p></div>
          <div className="rounded-2xl border border-border/70 bg-card p-4"><p className="text-sm text-muted-foreground">Laski cukrowe</p><p className="mt-1 text-2xl font-semibold tabular-nums">{Number(wallet.data?.candy_canes ?? 0).toLocaleString("pl-PL")} <img src="/winter-candy.svg" alt="" aria-hidden="true" className="inline-block h-7 w-7 align-[-6px]" /></p></div>
        </div>
        <div className="rounded-2xl border border-border/70 bg-card p-4 sm:flex sm:items-center sm:justify-between">
          <div><h3 className="font-semibold">Dzienna nagroda</h3><p className="mt-1 text-sm text-muted-foreground">50 ❄️ i 10 lasek cukrowych za codzienne logowanie.</p></div>
          <Button className="mt-3 sm:mt-0" onClick={() => daily.mutate()} disabled={daily.isPending}>{daily.isPending ? "Odbieranie…" : "Odbierz Daily"}</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => document.getElementById("winter-daily-mission")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="rounded-2xl border border-border/70 bg-card p-4 text-left hover:bg-muted/50"><span className="text-sm text-muted-foreground">Zadania</span><p className="mt-1 font-semibold">Dzisiejsza misja ↓</p></button>
          <button type="button" onClick={() => setTab("ranking")} className="rounded-2xl border border-border/70 bg-card p-4 text-left hover:bg-muted/50"><span className="text-sm text-muted-foreground">Rywalizacja</span><p className="mt-1 font-semibold">Ranking uczestników →</p></button>
        </div>
        <div id="winter-daily-mission" className="scroll-mt-24 space-y-3">
          <div><h3 className="text-lg font-semibold">Misja dnia</h3><p className="text-sm text-muted-foreground">Jedna wspólna misja dla wszystkich graczy z Twojego kraju. Zmienia się codziennie.</p></div>
          {!me?.countryId ? <p className="rounded-xl border border-border/70 bg-card p-4 text-sm text-muted-foreground">Przypisz kraj do konta, aby zobaczyć misję dzienną.</p> : dailyMission ? missionCard(dailyMission) : <p className="text-sm text-muted-foreground">Ładowanie misji…</p>}
        </div>
        <div className="space-y-3"><div><h3 className="text-lg font-semibold">Misje stałe</h3><p className="text-sm text-muted-foreground">Wszystkie dostępne misje, do wykonania jednorazowo.</p></div><div className="grid gap-3 md:grid-cols-2">{permanentMissions.map(missionCard)}</div></div>
        <div><h3 className="mb-3 font-semibold">{me?.isAdmin ? "Zgłoszenia do akceptacji" : "Moje zgłoszenia"}</h3>{submissionList(!!me?.isAdmin)}</div>
      </div> : null}

      {tab === "shop" ? <div className="space-y-4">
        <div><h2 className="text-xl font-semibold">Sklep Winter Fest</h2><p className="mt-1 text-sm text-muted-foreground">Przedmioty kupowane za waluty eventowe.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {shopItems.map((item) => <article key={item.id} className="rounded-2xl border border-border/70 bg-card p-4"><div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{item.name}</h3><span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs">Wkrótce</span></div><p className="mt-2 min-h-10 text-sm text-muted-foreground">{item.description}</p><div className="mt-4 border-t border-border/70 pt-3"><p className="font-semibold tabular-nums">{item.price} <span className="text-xs font-normal text-muted-foreground">{item.currency}</span></p></div></article>)}
        </div>
        <p className="text-xs text-muted-foreground">Zakupy i ekwipunek zostaną uruchomione po dopracowaniu zasad przedmiotów.</p>
      </div> : null}

      {tab === "ranking" ? <div className="space-y-4">
        <div><h2 className="text-xl font-semibold">Ranking Winter Fest</h2><p className="mt-1 text-sm text-muted-foreground">Zestawienie najbardziej aktywnych uczestników.</p></div>
        <div className="rounded-2xl border border-border/70 bg-card px-4 py-10 text-center"><p className="font-medium">Ranking w przygotowaniu</p><p className="mt-1 text-sm text-muted-foreground">Punkty aktywności będą naliczane w tle. W rankingu zobaczysz pozycje i nazwy graczy, bez liczby punktów.</p></div>
      </div> : null}

      {tab === "admin" && me?.isAdmin ? <div className="space-y-5">
        <div><h2 className="text-xl font-semibold">Panel administracyjny</h2><p className="mt-1 text-sm text-muted-foreground">Zarządzanie eventem Winter Fest.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {["Waluty graczy", "Przedmioty i ekwipunek", "Nagrody i szanse losowań", "Ranking aktywności"].map((label) => <div key={label} className="rounded-2xl border border-border/70 bg-card p-4"><p className="font-medium">{label}</p><p className="mt-1 text-xs text-muted-foreground">Panel zarządzania — do wdrożenia.</p></div>)}
        </div>
        <div><h3 className="mb-3 font-semibold">Oczekujące zgłoszenia misji</h3>{submissionList(true)}</div>
      </div> : null}
    </section>
  </AppShell>;
}
