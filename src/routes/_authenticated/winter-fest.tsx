import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { meQuery } from "@/lib/api";

export const Route = createFileRoute("/_authenticated/winter-fest")({
  component: WinterFest,
});

function WinterFest() {
  const { data: me } = useQuery(meQuery);

  return <AppShell me={me ?? null} title="Winter Fest">
    <section aria-label="Winter Fest" className="min-h-48" />
  </AppShell>;
}
