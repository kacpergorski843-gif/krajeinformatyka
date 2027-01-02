import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, CalendarClock, Users } from "lucide-react";
import { Panel } from "@/components/stat";
import { Skeleton } from "@/components/ui/skeleton";
import { adminUsersQuery, countriesQuery, economyRunsQuery } from "@/lib/api";
import type { AdminUser, EconomyRun } from "@/lib/admin-types";
import { dateTime, timeToDailyCycle } from "@/lib/format";

export function AdminKpis() {
  const countries = useQuery(countriesQuery);
  const users = useQuery(adminUsersQuery);
  const runs = useQuery(economyRunsQuery);
  const userRows = (Array.isArray(users.data) ? users.data : []) as AdminUser[];
  const latestRun = (runs.data ?? [])[0] as EconomyRun | undefined;

  return (
    <section className="grid min-w-0 gap-3 sm:grid-cols-3" aria-label="Najważniejsze wskaźniki">
      <Kpi icon={<Building2 />} label="Państwa" value={String(countries.data?.length ?? 0)} hint="aktywnych rekordów" loading={countries.isLoading} />
      <Kpi icon={<Users />} label="Gracze" value={String(userRows.length)} hint={`${userRows.filter((user) => user.country_id).length} z przypisanym państwem`} loading={users.isLoading} />
      <CountdownKpi latestRun={latestRun} loading={runs.isLoading} />
    </section>
  );
}

function useCycleCountdown() {
  const [countdown, setCountdown] = useState(() => timeToDailyCycle());

  useEffect(() => {
    const timer = window.setInterval(() => setCountdown(timeToDailyCycle()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return countdown;
}

function CountdownKpi({ latestRun, loading }: { latestRun?: EconomyRun; loading: boolean }) {
  const countdown = useCycleCountdown();
  return <Kpi icon={<CalendarClock />} label="Cykl dobowy" value={countdown} hint={latestRun ? `Ostatni: ${dateTime(latestRun.ran_at)}` : "Brak wcześniejszych rozliczeń"} loading={loading} />;
}

function Kpi({ icon, label, value, hint, loading }: { icon: ReactNode; label: string; value: string; hint: string; loading: boolean }) {
  return (
    <Panel className="min-w-0 p-3 sm:p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="label-hud truncate">{label}</p>
          {loading ? <Skeleton className="mt-2 h-7 w-24" /> : <p className="num mt-1 truncate text-xl text-primary sm:text-2xl">{value}</p>}
          <p className="mt-1 truncate text-[11px] text-muted-foreground">{hint}</p>
        </div>
        <span className="grid size-9 shrink-0 place-items-center border border-primary/30 bg-primary/10 text-primary [&_svg]:size-4">{icon}</span>
      </div>
    </Panel>
  );
}
