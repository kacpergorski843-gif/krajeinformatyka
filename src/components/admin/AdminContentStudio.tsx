import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Save, Trash2, Eye, EyeOff, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

// Shared editor for global pages and event-specific content.
type BlockType = "heading" | "text" | "notice" | "button" | "divider" | "stat";
type ContentBlock = { id: string; type: BlockType; text?: string; label?: string; value?: string; href?: string };
type ContentPage = { id: string; scope_type: "global" | "event"; scope_id: string; slug: string; title: string; description: string; status: "draft" | "published" | "archived"; access_level: "public" | "authenticated" | "admin"; sort_order: number; blocks: ContentBlock[] };
const blank = (scope: "global" | "event", eventId: string): ContentPage => ({ id: "", scope_type: scope, scope_id: scope === "global" ? "global" : eventId, slug: "", title: "", description: "", status: "draft", access_level: "authenticated", sort_order: 0, blocks: [] });
const blockLabels: Record<BlockType, string> = { heading: "Nagłówek", text: "Tekst", notice: "Komunikat", button: "Przycisk", divider: "Separator", stat: "Wskaźnik" };

export function AdminContentStudio({ scopeType = "global", eventId = "winter_fest_2026" }: { scopeType?: "global" | "event"; eventId?: string }) {
  const qc = useQueryClient();
  const scope = scopeType;
  const [draft, setDraft] = useState<ContentPage>(() => blank(scopeType, eventId));
  const [preview, setPreview] = useState(true);
  const pages = useQuery({
    queryKey: ["admin_content_pages", scope, eventId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("admin_content_pages").select("id,scope_type,scope_id,slug,title,description,status,access_level,sort_order,blocks").eq("scope_type", scope).eq("scope_id", scope === "global" ? "global" : eventId).order("sort_order").order("title");
      if (error) throw error;
      return (data ?? []) as ContentPage[];
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase as any).rpc("admin_content_save_page", {
        p_id: draft.id || null, p_scope_type: scope, p_scope_id: scope === "global" ? "global" : eventId,
        p_slug: draft.slug.trim().toLowerCase(), p_title: draft.title.trim(), p_description: draft.description,
        p_status: draft.status, p_access_level: draft.access_level, p_sort_order: draft.sort_order,
        p_blocks: draft.blocks.map(({ type, text, label, value, href }) => ({ type, text: text ?? "", label: label ?? "", value: value ?? "", href: href ?? "" })),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async () => { toast.success("Zapisano stronę"); setDraft(blank(scope, eventId)); await qc.invalidateQueries({ queryKey: ["admin_content_pages"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await (supabase as any).rpc("admin_content_delete_page", { p_id: id }); if (error) throw error; },
    onSuccess: async () => { toast.success("Usunięto stronę"); setDraft(blank(scope, eventId)); await qc.invalidateQueries({ queryKey: ["admin_content_pages"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const currentPage = useMemo(() => pages.data?.find(p => p.id === draft.id), [pages.data, draft.id]);
  const patch = (changes: Partial<ContentPage>) => setDraft(current => ({ ...current, ...changes }));
  const addBlock = (type: BlockType) => patch({ blocks: [...draft.blocks, { id: crypto.randomUUID(), type, text: "", label: "", value: "", href: "" }] });
  const patchBlock = (id: string, changes: Partial<ContentBlock>) => patch({ blocks: draft.blocks.map(block => block.id === id ? { ...block, ...changes } : block) });
  const removeBlock = (id: string) => patch({ blocks: draft.blocks.filter(block => block.id !== id) });
  const moveBlock = (index: number, direction: -1 | 1) => { const next = [...draft.blocks]; const target = index + direction; if (target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; patch({ blocks: next }); };
  const inputClass = "h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const areaClass = "min-h-24 w-full rounded-xl border border-input bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const valid = /^[a-z0-9][a-z0-9-]{0,79}$/.test(draft.slug.trim()) && !!draft.title.trim() && draft.blocks.length <= 100;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-sm font-semibold">Studio stron i komponentów</p><p className="text-xs text-muted-foreground">Buduj strony z gotowych, bezpiecznych bloków bez kodowania.</p></div>
      <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">{scope === "global" ? "Panel globalny" : "Panel Winter Fest"}</span>
    </div>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.4fr)]">
      <section className="min-w-0 space-y-3 rounded-2xl border border-border/70 bg-card p-3">
        <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Strony ({pages.data?.length ?? 0})</h3>{scope === "global" ? <Button size="sm" onClick={() => setDraft(blank(scope, eventId))}><Plus className="mr-1 size-4"/>Nowa</Button> : null}</div>
        {pages.isLoading ? <p className="p-3 text-sm text-muted-foreground">Ładowanie…</p> : null}
        {(pages.data ?? []).map(page => <button key={page.id} onClick={() => setDraft({ ...page, blocks: (page.blocks ?? []).map((b, i) => ({ ...b, id: b.id || String(i) })) })} className={`w-full rounded-xl border p-3 text-left transition-colors ${draft.id === page.id ? "border-primary bg-primary/5" : "border-border/70 hover:bg-secondary/50"}`}>
          <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{page.title}</span><span className="text-[10px] uppercase text-muted-foreground">{page.status === "published" ? "Opublikowana" : page.status === "draft" ? "Szkic" : "Archiwum"}</span></span><span className="mt-1 block truncate text-xs text-muted-foreground">/strony/{page.scope_type === "event" ? "winter-fest--" : ""}{page.slug}</span>
        </button>)}
        {!pages.isLoading && !pages.data?.length ? <p className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">{scope === "global" ? "Brak stron. Utwórz pierwszą stronę." : "Brak dodatkowych stron eventu."}</p> : null}
      </section>
      <section className={`min-w-0 space-y-4 rounded-2xl border border-border/70 bg-card p-3 sm:p-4 ${scope === "event" && !draft.id ? "hidden" : ""}`}>
        <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{draft.id ? "Edytuj stronę" : scope === "global" ? "Nowa strona" : "Wybierz stronę"}</h3><Button variant="ghost" size="sm" onClick={() => setPreview(v => !v)}>{preview ? <EyeOff className="mr-1 size-4"/> : <Eye className="mr-1 size-4"/>}{preview ? "Ukryj podgląd" : "Podgląd"}</Button></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-muted-foreground">Tytuł<input className={inputClass} value={draft.title} maxLength={120} onChange={e => patch({ title: e.target.value })}/></label>
          <label className="space-y-1 text-xs text-muted-foreground">Adres URL (slug)<input className={inputClass} value={draft.slug} maxLength={80} onChange={e => patch({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} placeholder="np. informacje"/></label>
        </div>
        <label className="block space-y-1 text-xs text-muted-foreground">Krótki opis<textarea className={areaClass} rows={2} value={draft.description} maxLength={500} onChange={e => patch({ description: e.target.value })}/></label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs text-muted-foreground">Publikacja<select className={inputClass} value={draft.status} onChange={e => patch({ status: e.target.value as ContentPage["status"] })}><option value="draft">Szkic</option><option value="published">Opublikuj</option><option value="archived">Archiwum</option></select></label>
          <label className="space-y-1 text-xs text-muted-foreground">Dostęp<select className={inputClass} value={draft.access_level} onChange={e => patch({ access_level: e.target.value as ContentPage["access_level"] })}><option value="public">Publiczny</option><option value="authenticated">Zalogowani</option><option value="admin">Administracja</option></select></label>
          <label className="space-y-1 text-xs text-muted-foreground">Kolejność<input className={inputClass} type="number" value={draft.sort_order} onChange={e => patch({ sort_order: Number(e.target.value) || 0 })}/></label>
        </div>
        <div className="space-y-3 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">Komponenty ({draft.blocks.length})</h4><div className="flex flex-wrap gap-1">{(Object.keys(blockLabels) as BlockType[]).map(type => <Button key={type} size="sm" variant="outline" onClick={() => addBlock(type)}><Plus className="mr-1 size-3"/>{blockLabels[type]}</Button>)}</div></div>
          {draft.blocks.map((block, index) => <div key={block.id} className="space-y-2 rounded-xl border border-border/70 p-3">
            <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-xs font-semibold"><GripVertical className="size-3 text-muted-foreground"/>{blockLabels[block.type]}</span><div className="flex gap-1"><Button size="icon" variant="ghost" className="size-7" disabled={index === 0} onClick={() => moveBlock(index,-1)}>↑</Button><Button size="icon" variant="ghost" className="size-7" disabled={index === draft.blocks.length-1} onClick={() => moveBlock(index,1)}>↓</Button><Button size="icon" variant="ghost" className="size-7 text-destructive" onClick={() => removeBlock(block.id)}><Trash2 className="size-3"/></Button></div></div>
            {block.type === "divider" ? <p className="text-xs text-muted-foreground">Linia oddzielająca sekcje.</p> : <>
              {block.type === "button" || block.type === "stat" ? <div className="grid gap-2 sm:grid-cols-2"><input className={inputClass} placeholder={block.type === "button" ? "Etykieta przycisku" : "Etykieta wskaźnika"} value={block.label ?? ""} onChange={e => patchBlock(block.id,{label:e.target.value})}/><input className={inputClass} placeholder={block.type === "button" ? "Adres / ścieżka (np. /ranking)" : "Wartość"} value={block.type === "button" ? block.href ?? "" : block.value ?? ""} onChange={e => patchBlock(block.id,block.type === "button" ? {href:e.target.value} : {value:e.target.value})}/></div> : null}
              {block.type !== "stat" && block.type !== "button" ? <textarea className={areaClass} rows={block.type === "heading" ? 2 : 4} placeholder={block.type === "heading" ? "Nagłówek sekcji" : block.type === "notice" ? "Treść komunikatu" : "Treść tekstu"} value={block.text ?? ""} maxLength={5000} onChange={e => patchBlock(block.id,{text:e.target.value})}/> : null}
            </>}
          </div>)}
          {!draft.blocks.length ? <p className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">Dodaj blok, aby zbudować zawartość strony.</p> : null}
        </div>
        {preview ? <div className="space-y-3 rounded-2xl border border-primary/20 bg-background p-4"><div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Podgląd strony</p><h2 className="mt-1 text-xl font-semibold">{draft.title || "Tytuł strony"}</h2><p className="text-sm text-muted-foreground">{draft.description}</p></div>{draft.blocks.map(block => <div key={block.id}>{block.type === "heading" ? <h3 className="text-lg font-semibold">{block.text}</h3> : null}{block.type === "text" ? <p className="whitespace-pre-wrap text-sm leading-relaxed">{block.text}</p> : null}{block.type === "notice" ? <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">{block.text}</div> : null}{block.type === "divider" ? <hr className="border-border"/> : null}{block.type === "button" ? <span className="inline-flex rounded-xl bg-primary px-4 py-2 text-sm text-primary-foreground">{block.label || "Przycisk"} ↗</span> : null}{block.type === "stat" ? <div className="inline-flex min-w-28 flex-col rounded-xl border border-border p-3"><span className="text-xs text-muted-foreground">{block.label}</span><strong className="text-xl">{block.value}</strong></div> : null}</div>)}</div> : null}
        <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-3"><div>{draft.id ? <Button variant="destructive" onClick={() => remove.mutate(draft.id)} disabled={remove.isPending}><Trash2 className="mr-1 size-4"/>Usuń stronę</Button> : null}</div><Button onClick={() => save.mutate()} disabled={!valid || save.isPending || (scope === "event" && !draft.id)}><Save className="mr-1 size-4"/>{save.isPending ? "Zapisywanie…" : "Zapisz stronę"}</Button></div>
        <p className="text-[11px] text-muted-foreground">Dozwolone bloki: nagłówek, tekst, komunikat, przycisk, separator i wskaźnik. Zapis jest walidowany po stronie bazy. Linki i interakcje nie wykonują kodu użytkownika.</p>
      </section>
    </div>
  </div>;
}
