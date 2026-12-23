import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";

type NavSetting = { label: string; visible: boolean; sort_order: number };
type PageSetting = { title: string; subtitle: string };
type SettingRow = { setting_key: string; settings: NavSetting | PageSetting };
const navDefaults: Record<string, NavSetting> = {
  "nav.panstwo": { label: "Państwo", visible: true, sort_order: 10 },
  "nav.swiat": { label: "Świat", visible: true, sort_order: 20 },
  "nav.regiony": { label: "Regiony", visible: true, sort_order: 30 },
  "nav.arsenal": { label: "Arsenał", visible: true, sort_order: 40 },
  "nav.sklep": { label: "Sklep", visible: true, sort_order: 50 },
  "nav.rynek": { label: "Rynek", visible: true, sort_order: 60 },
  "nav.ranking": { label: "Ranking", visible: true, sort_order: 70 },
  "nav.transfer": { label: "Transfery", visible: true, sort_order: 80 },
};
const pageDefaults: Record<string, PageSetting> = {
  "page.panstwo": { title: "Państwo", subtitle: "" },
  "page.swiat": { title: "Świat", subtitle: "" },
  "page.regiony": { title: "Regiony", subtitle: "" },
  "page.arsenal": { title: "Arsenał", subtitle: "" },
  "page.sklep": { title: "Sklep", subtitle: "" },
  "page.rynek": { title: "Rynek", subtitle: "" },
  "page.ranking": { title: "Ranking", subtitle: "" },
  "page.transfer": { title: "Transfery", subtitle: "" },
};
const labels: Record<string, string> = { panstwo: "Państwo", swiat: "Świat", regiony: "Regiony", arsenal: "Arsenał", sklep: "Sklep", rynek: "Rynek", ranking: "Ranking", transfer: "Transfery" };

export function AdminAppUiEditor() {
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, NavSetting | PageSetting>>({});
  const query = useQuery({
    queryKey: ["admin_app_ui_settings_rows"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("app_ui_settings").select("setting_key,settings");
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as SettingRow[];
    },
  });
  const saved = useMemo(() => Object.fromEntries((Array.isArray(query.data) ? query.data : []).map(row => [row.setting_key, row.settings])), [query.data]);
  const value = <T extends NavSetting | PageSetting>(key: string, fallback: T) => (drafts[key] ?? saved[key] ?? fallback) as T;
  const save = useMutation({
    mutationFn: async ({ key, settings }: { key: string; settings: NavSetting | PageSetting }) => {
      const { error } = await (supabase as any).rpc("admin_save_app_ui_setting", { p_setting_key: key, p_settings: settings });
      if (error) throw error;
    },
    onSuccess: async (_, vars) => { setDrafts(current => { const next = { ...current }; delete next[vars.key]; return next; }); await Promise.all([qc.invalidateQueries({ queryKey: ["admin_app_ui_settings_rows"] }), qc.invalidateQueries({ queryKey: ["app_ui_settings"] })]); toast.success("Zapisano ustawienia elementu"); },
    onError: (error: Error) => toast.error(error.message),
  });
  const edit = (key: string, settings: NavSetting | PageSetting) => setDrafts(current => ({ ...current, [key]: settings }));
  const inputClass = "h-10 rounded-xl";
  return <div className="space-y-5">
    <div><h2 className="text-base font-semibold">Edytor istniejącego interfejsu</h2><p className="mt-1 text-xs text-muted-foreground">Zmiany są zapisywane w bazie i od razu używane przez aplikację. Edycja obejmuje obecnie nawigację oraz nagłówki ekranów.</p></div>
    <section className="space-y-3 rounded-2xl border border-border/70 bg-card p-4">
      <div><h3 className="text-sm font-semibold">Menu główne</h3><p className="text-xs text-muted-foreground">Zmieniaj nazwy, widoczność i kolejność istniejących pozycji.</p></div>
      {Object.entries(navDefaults).map(([key, fallback]) => {
        const item = value(key, fallback) as NavSetting;
        return <div key={key} className="grid gap-2 rounded-xl border border-border/60 p-3 sm:grid-cols-[minmax(0,1fr)_110px_90px_auto] sm:items-center">
          <div className="min-w-0"><p className="text-xs font-medium">{labels[key.slice(4)]}</p><Input className={inputClass+" mt-1"} value={item.label} maxLength={40} onChange={e => edit(key,{...item,label:e.target.value})}/></div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground"><Switch checked={item.visible} onCheckedChange={visible => edit(key,{...item,visible})}/> Widoczna</label>
          <label className="text-xs text-muted-foreground">Kolejność<Input className={inputClass+" mt-1"} type="number" min={0} max={999} value={item.sort_order} onChange={e => edit(key,{...item,sort_order:Number(e.target.value)})}/></label>
          <Button size="sm" onClick={() => save.mutate({key,settings:item})} disabled={save.isPending || !item.label.trim()}><Save className="mr-1 size-3"/>Zapisz</Button>
        </div>;
      })}
    </section>
    <section className="space-y-3 rounded-2xl border border-border/70 bg-card p-4">
      <div><h3 className="text-sm font-semibold">Nagłówki istniejących ekranów</h3><p className="text-xs text-muted-foreground">Edytuj tytuł wyświetlany w górnej belce aplikacji.</p></div>
      <div className="grid gap-3 md:grid-cols-2">
        {Object.entries(pageDefaults).map(([key,fallback]) => {
          const item = value(key,fallback) as PageSetting;
          return <div key={key} className="space-y-2 rounded-xl border border-border/60 p-3">
            <p className="text-xs font-semibold">{labels[key.slice(5)]}</p>
            <Input className={inputClass} value={item.title} maxLength={80} onChange={e => edit(key,{...item,title:e.target.value})} placeholder="Tytuł ekranu"/>
            <Input className={inputClass} value={item.subtitle} maxLength={160} onChange={e => edit(key,{...item,subtitle:e.target.value})} placeholder="Podtytuł (opcjonalnie)"/>
            <Button size="sm" onClick={() => save.mutate({key,settings:item})} disabled={save.isPending || !item.title.trim()}><Save className="mr-1 size-3"/>Zapisz nagłówek</Button>
          </div>;
        })}
      </div>
    </section>
    <p className="text-[11px] text-muted-foreground">Pozostałe moduły (formularze, karty danych, tabele i mechaniki) wymagają osobnych, bezpiecznych punktów konfiguracji. Nie pozwalamy na wstrzykiwanie dowolnego kodu do aplikacji.</p>
  </div>;
}
