import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { meQuery } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/strony/$slug")({ component: CustomPage });
type Block = { type: string; text?: string; label?: string; value?: string; href?: string };
function CustomPage() {
  const { slug: routeSlug } = Route.useParams();
  const isEventPage = routeSlug.startsWith("winter-fest--");
  const slug = isEventPage ? routeSlug.slice("winter-fest--".length) : routeSlug;
  const { data: me } = useQuery(meQuery);
  const page = useQuery({
    queryKey: ["custom_page", isEventPage ? "event" : "global", slug],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("admin_content_pages").select("title,description,access_level,blocks").eq("slug", slug).eq("scope_type", isEventPage ? "event" : "global").eq("scope_id", isEventPage ? "winter_fest_2026" : "global").eq("status", "published").maybeSingle();
      if (error) throw error;
      if (!data || (data.access_level === "admin" && !me?.isAdmin)) return null;
      return data as { title: string; description: string; access_level: string; blocks: Block[] };
    },
    enabled: !!me,
  });
  const blocks = page.data?.blocks ?? [];
  return <AppShell me={me ?? null} title={page.data?.title ?? "Strona"}>
    <div className="mx-auto max-w-4xl space-y-5">
      {page.isLoading ? <div className="rounded-2xl border border-border p-6 text-sm text-muted-foreground">Ładowanie strony…</div> : null}
      {!page.isLoading && !page.data ? <div className="rounded-2xl border border-border p-6"><h2 className="font-semibold">Nie znaleziono strony</h2><p className="mt-1 text-sm text-muted-foreground">Strona nie istnieje, nie jest opublikowana lub nie masz do niej dostępu.</p></div> : null}
      {page.data ? <><header><h1 className="text-2xl font-semibold tracking-tight">{page.data.title}</h1>{page.data.description ? <p className="mt-2 text-sm text-muted-foreground">{page.data.description}</p> : null}</header>
      {blocks.map((block, index) => <section key={index}>
        {block.type === "heading" ? <h2 className="text-xl font-semibold">{block.text}</h2> : null}
        {block.type === "text" ? <p className="whitespace-pre-wrap text-sm leading-7">{block.text}</p> : null}
        {block.type === "notice" ? <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm leading-relaxed">{block.text}</div> : null}
        {block.type === "divider" ? <hr className="border-border"/> : null}
        {block.type === "stat" ? <div className="inline-flex min-w-32 flex-col rounded-2xl border border-border p-4"><span className="text-xs text-muted-foreground">{block.label}</span><strong className="mt-1 text-2xl">{block.value}</strong></div> : null}
        {block.type === "button" && block.href?.startsWith("/") && !block.href.startsWith("//") ? <Link to={block.href as never} className="inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">{block.label || "Otwórz"} →</Link> : null}
      </section>)}</> : null}
    </div>
  </AppShell>;
}
