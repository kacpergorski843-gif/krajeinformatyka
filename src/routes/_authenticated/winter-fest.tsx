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

type Mission = { id: string; title: string; description: string; mission_type: "daily" | "permanent"; verification: "automatic" | "admin"; snowflakes_reward: number; candy_reward: number };
type Submission = { id: string; user_id: string; mission_id: string; mission_date: string | null; proof: string; status: string; created_at: string; review_note: string };

function WinterFest() {
  const { data: me } = useQuery(meQuery);
  const qc = useQueryClient();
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
    onSuccess: async () => { toast.success("Odebrano dzienną nagrodę: 50 ❄️ i 10 lasek cukrowych"); await refresh(); },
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
  const dailyMissions = (missions.data ?? []).filter((m) => m.mission_type === "daily");
  const permanentMissions = (missions.data ?? []).filter((m) => m.mission_type === "permanent");
  const ownSubmissions = submissions.data ?? [];
  const hasSubmitted = (mission: Mission) => ownSubmissions.some((s) => s.user_id === me?.userId && s.mission_id === mission.id && (mission.mission_type === "permanent" || s.mission_date === new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Warsaw" })));
  const missionCard = (m: Mission) => (
    <article key={m.id} className="rounded-2xl border border-border/70 bg-card/70 p-4">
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
  return <AppShell me={me ?? null} title="Winter Fest">
    <section aria-label="Winter Fest" className="winter-fest-theme winter-wonderland space-y-6">
      <header className="ww-hero">
        <div className="ww-hero-stars" aria-hidden="true">✦　·　❄　·　✧　·　❄　·　✦</div>
        <p className="ww-eyebrow">20 GRUDNIA · KRAINA WIECZNEJ ZIMY</p>
        <h2>Winter Wonderland</h2>
        <p className="ww-tagline">Przekrocz granicę codzienności. Tu zaczyna się magia zimy.</p>
        <div className="ww-hero-rule"><span>❄</span></div>
        <p className="ww-hero-caption">TWOJA ŚWIĄTECZNA PODRÓŻ</p>
      </header>
      <div className="ww-section-intro"><span>01 / TWOJE ZASOBY</span><i>To, co udało Ci się odnaleźć w tej krainie</i></div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border winter-fest-snow p-4"><p className="text-sm text-muted-foreground">Płatki śniegu</p><p className="mt-1 text-2xl font-semibold tabular-nums">{Number(wallet.data?.snowflakes ?? 0).toLocaleString("pl-PL")} ❄️</p></div>
        <div className="rounded-2xl border winter-fest-candy p-4"><p className="text-sm text-muted-foreground">Laski cukrowe</p><p className="mt-1 text-2xl font-semibold tabular-nums">{Number(wallet.data?.candy_canes ?? 0).toLocaleString("pl-PL")} <img src="/winter-candy.svg" alt="" aria-hidden="true" className="inline-block h-7 w-7 align-[-6px]" /></p></div>
      </div>
      <div className="ww-daily rounded-2xl border p-4 sm:flex sm:items-center sm:justify-between">
        <div><h2 className="font-semibold">Dzienna nagroda</h2><p className="mt-1 text-sm text-muted-foreground">50 ❄️ i 10 <img src="/winter-candy.svg" alt="" aria-hidden="true" className="inline-block h-4 w-4 align-[-3px]" /> za logowanie każdego dnia.</p></div>
        <Button className="mt-3 sm:mt-0" onClick={() => daily.mutate()} disabled={daily.isPending}>Odbierz Daily</Button>
      </div>
      <div><div className="ww-section-intro"><span>02 / CODZIENNE ODKRYCIA</span><i>Nowe ślady pojawiają się każdego dnia</i></div><h2 className="mb-3 text-lg font-semibold">Misje dzienne</h2><div className="grid gap-3 md:grid-cols-2">{dailyMissions.map(missionCard)}</div></div>
      <div><div className="ww-section-intro"><span>03 / WIELKIE WYZWANIA</span><i>Niektóre historie zapisują się na zawsze</i></div><h2 className="mb-3 text-lg font-semibold">Misje stałe</h2><div className="grid gap-3 md:grid-cols-2">{permanentMissions.map(missionCard)}</div></div>
      <div><div className="ww-section-intro"><span>04 / DZIENNIK PODRÓŻY</span><i>Ślad Twoich dokonań w Winter Wonderland</i></div><h2 className="mb-3 text-lg font-semibold">{me?.isAdmin ? "Zgłoszenia do akceptacji" : "Moje zgłoszenia"}</h2>
        <div className="space-y-2">{ownSubmissions.filter((s) => me?.isAdmin ? s.status === "pending" : true).map((s) => {
          const mission = missions.data?.find((m) => m.id === s.mission_id);
          return <div key={s.id} className="rounded-xl border border-border/70 bg-card/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{mission?.title ?? s.mission_id}</p><p className="mt-1 text-sm text-muted-foreground">{s.proof}</p></div><span className="text-xs text-muted-foreground">{s.status === "pending" ? "Oczekuje" : s.status === "approved" ? "Zaakceptowano" : "Odrzucono"}</span></div>
            {me?.isAdmin && s.status === "pending" ? <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => review.mutate({ id: s.id, approve: true })} disabled={review.isPending}>Akceptuj</Button><Button size="sm" variant="outline" onClick={() => review.mutate({ id: s.id, approve: false })} disabled={review.isPending}>Odrzuć</Button></div> : null}
          </div>;
        })}{!ownSubmissions.length ? <p className="text-sm text-muted-foreground">Brak zgłoszeń.</p> : null}</div>
      </div>
    </section>
  </AppShell>;
}
