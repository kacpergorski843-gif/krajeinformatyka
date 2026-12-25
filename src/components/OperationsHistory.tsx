import { groupDigits, big } from "@/lib/format";
import { useMemo, useState } from "react";
import { ChevronRight, History } from "lucide-react";
import { Panel, SectionTitle } from "@/components/stat";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dateTime, fmtKR, fmtKRCompact, units, RESOURCE_LABELS } from "@/lib/format";

export type TxRow = {
  id: string;
  kind: string;
  label: string;
  amount_kr: string;
  created_at: string;
  details?: Record<string, unknown> | null;
};

type View = "all" | "payouts" | "purchases" | "transfers";

const RESOURCE_NAMES: Record<string, string> = {
  ...RESOURCE_LABELS,
  balance: "KR",
  aa_defense: "OPL",
  soldier_packs: "Żołnierze",
  tank_packs: "Czołgi",
  missile_1: "Rakiety I",
  missile_2: "Rakiety II",
  missile_3: "Rakiety III",
};

const kindName: Record<string, string> = {
  ECONOMY: "Wypłata dzienna",
  PURCHASE: "Zakup",
  TRANSFER: "Transfer",
  BUILD: "Budowa",
  DEMOLISH: "Rozbiórka",
  STRIKE: "Atak rakietowy",
  DEFENSE: "Obrona",
  ADMIN: "Administracja",
  WINTER_FEST_REWARD: "Nagroda z worka prezentów",
};

function details(t: TxRow) { return t.details ?? {}; }

const DETAIL_LABELS: Record<string, string> = {
  resource: "Surowiec", amount: "Ilość", qty: "Ilość", quantity: "Ilość",
  item: "Przedmiot", item_id: "ID przedmiotu", building: "Budynek",
  building_type: "Typ budynku", region: "Region", region_id: "Region",
  region_name: "Region", unit: "Jednostka", price: "Cena", cost: "Koszt",
  reason: "Powód", direction: "Kierunek", old_balance: "Poprzednie saldo",
  new_balance: "Nowe saldo", balance_before: "Saldo przed", balance_after: "Saldo po",
  coal: "Węgiel", oil: "Ropa", copper: "Miedź", iron: "Żelazo", uranium: "Uran",
  missile_code: "Typ rakiety", target: "Cel", source: "Źródło",
  slot_index: "Numer slotu", title: "Tytuł", name: "Nazwa",
};
function detailLabel(key: string) {
  return DETAIL_LABELS[key] ?? key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toLocaleUpperCase("pl-PL"));
}
function detailValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Tak" : "Nie";
  if (Array.isArray(value)) return value.map(detailValue).join(", ");
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>)
    .map(([key, item]) => `${detailLabel(key)}: ${detailValue(item)}`).join(" · ");
  return String(value);
}
function operationDetails(t: TxRow) {
  return Object.entries(details(t)).filter(([key, value]) =>
    !["rewards", "old", "new", "direction", "resource", "amount", "qty", "item"].includes(key)
    && value !== null && value !== undefined && value !== ""
  );
}

function isPayout(t: TxRow) { return t.kind === "ECONOMY"; }
function isPurchase(t: TxRow) { return t.kind === "PURCHASE"; }
function isTransfer(t: TxRow) { return t.kind === "TRANSFER"; }
function isGiftReward(t: TxRow) { return t.kind === "WINTER_FEST_REWARD"; }
type GiftReward = { name: string; id: string; reward_type: string; payload: Record<string, unknown> };
function giftRewards(t: TxRow): GiftReward[] {
  const rewards = details(t).rewards;
  if (!Array.isArray(rewards)) return [];
  return rewards.filter((reward): reward is Record<string, unknown> => !!reward && typeof reward === "object")
    .map((reward) => ({
      name: String(reward.name ?? reward.id ?? "Nagroda"),
      id: String(reward.id ?? ""),
      reward_type: String(reward.reward_type ?? "item"),
      payload: reward.payload && typeof reward.payload === "object" && !Array.isArray(reward.payload)
        ? reward.payload as Record<string, unknown> : {},
    }));
}
function giftRewardInfo(reward: GiftReward): string[] {
  const payload = reward.payload;
  const info: string[] = [];
  if (reward.reward_type === "currency") {
    const currency = String(payload.currency ?? "");
    const amount = payload.amount;
    if (amount !== undefined && amount !== null) {
      info.push(currency === "KR" ? fmtKRCompact(String(amount)) : `${groupDigits(String(amount))} ${currency}`.trim());
    }
  } else if (reward.reward_type === "building") {
    if (payload.production_per_day !== undefined) {
      const currency = String(payload.production_currency ?? "");
      const amount = groupDigits(String(payload.production_per_day));
      info.push(`Produkcja: ${amount} ${currency} dziennie`);
    }
    if (payload.permanent === true) info.push("Na stałe");
    if (payload.requires_empty_region_slot === true) info.push("Wymaga wolnego regionu");
  } else if (reward.reward_type === "regional_title") {
    if (payload.bonus_percent !== undefined) info.push(`Bonus do dochodu: +${String(payload.bonus_percent)}%`);
    if (payload.permanent === true) info.push("Tytuł na stałe");
  } else if (reward.reward_type === "item") {
    const item = String(payload.inventory_item_id ?? reward.id);
    const itemNames: Record<string, string> = {
      rocket_1: "Rakieta poziomu I", rocket_2: "Rakieta poziomu II",
      rocket_3: "Rakieta poziomu III", gift_factory: "Fabryka prezentów",
      coal_factory: "Świąteczna wytwórnia węgla",
    };
    if (itemNames[item] && itemNames[item] !== reward.name) info.push(itemNames[item]);
    else if (item.startsWith("rocket_")) info.push("Dodano do arsenału państwa");
  }
  return info;
}

function transferInfo(t: TxRow) {
  if (!isTransfer(t)) return null;
  const d = details(t);
  const resource = String(d.resource ?? "");
  const amount = String(d.amount ?? "0");
  const direction = d.direction === "in" ? "in" : "out";
  const arrow = t.label.includes("→") ? "→" : t.label.includes("←") ? "←" : null;
  const otherName = arrow ? t.label.split(arrow)[1]?.trim() : "drugie państwo";
  return { resource, amount, direction, otherName: otherName || "drugie państwo" };
}

function readableLabel(t: TxRow) {
  const transfer = transferInfo(t);
  if (transfer) {
    const resource = RESOURCE_NAMES[transfer.resource] ?? transfer.resource;
    return transfer.direction === "out" ? `Wysłano ${resource} do ${transfer.otherName}` : `Otrzymano ${resource} od ${transfer.otherName}`;
  }
  if (isPayout(t)) return "Wypłata dzienna";
  if (isGiftReward(t)) return "Otworzono worek prezentów";
  if (isPurchase(t)) return t.label.replace(/^Zakup:\s*/i, "");
  return t.label;
}

function displayAmount(t: TxRow) {
  if (isGiftReward(t)) return "3 nagrody";
  const transfer = transferInfo(t);
  if (transfer && transfer.resource !== "balance") return `${transfer.direction === "in" ? "+" : "−"}${groupDigits(transfer.amount)} ${RESOURCE_NAMES[transfer.resource] ?? transfer.resource}`;
  const amount = big(t.amount_kr || "0");
  return `${amount > 0n ? "+" : ""}${isPayout(t) ? fmtKRCompact(t.amount_kr) : fmtKR(t.amount_kr)}`;
}

function parseExactInteger(value: unknown): bigint {
  const raw = String(value ?? "0").trim();
  if (/^-?\d+$/.test(raw)) return big(raw);
  const legacy = Number(raw);
  return Number.isFinite(legacy) ? big(Math.trunc(legacy)) : 0n;
}

function payoutResources(t: TxRow) {
  const d = details(t);
  const production: Array<[string, string]> = [
    ["coal", "coal_prod"],
    ["oil", "oil"],
    ["copper", "copper"],
    ["iron", "iron"],
    ["uranium", "uranium"],
  ];
  return production.map(([key, productionKey]) => {
    const produced = parseExactInteger(d[productionKey]);
    const consumed = key === "coal" ? parseExactInteger(d.coal_upkeep) : 0n;
    const net = produced - consumed;
    return { key, label: RESOURCE_NAMES[key] ?? key, produced, consumed, net };
  }).filter((x) => x.produced !== 0n || x.consumed !== 0n);
}

function payoutBreakdown(t: TxRow) {
  const d = details(t);
  const fields: Array<[string, string]> = [["Dochód brutto", "gross_income"], ["Utrzymanie węgla", "coal_upkeep"], ["Bonus", "bonus"]];
  return fields.map(([label, key]) => ({ label, key, value: parseExactInteger(d[key]) })).filter((x) => x.value !== 0n);
}

function purchaseInfo(t: TxRow) {
  const d = details(t);
  const qty = Math.max(1, Number(d.qty ?? 1));
  const rawTotal = big(t.amount_kr || "0");
  const total = rawTotal < 0n ? -rawTotal : rawTotal;
  return { qty, total, unit: total / big(qty), item: String(d.item ?? "") };
}

export function OperationsHistory({ rows, title = "Historia operacji" }: { rows: TxRow[] | undefined; title?: string }) {
  const [view, setView] = useState<View>("all");
  const [full, setFull] = useState(false);
  const [selected, setSelected] = useState<TxRow | null>(null);
  const filtered = useMemo(() => (rows ?? []).filter((t) => {
    if (view === "payouts" && !isPayout(t)) return false;
    if (view === "purchases" && !isPurchase(t)) return false;
    if (view === "transfers" && !isTransfer(t)) return false;
    return true;
  }), [rows, view]);
  const ordered = useMemo(() => [...filtered].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)), [filtered]);
  const visible = full ? ordered : ordered.slice(0, 5);

  return (<>
    <SectionTitle>{title}</SectionTitle>
    <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {([["all", "Wszystko"], ["payouts", "Wypłaty"], ["purchases", "Zakupy"], ["transfers", "Transfery"]] as const).map(([key, label]) => <button key={key} type="button" onClick={() => setView(key)} className={`min-h-10 rounded-lg border px-3 py-2 text-xs font-medium transition ${view === key ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground hover:bg-secondary/40"}`}>{label}</button>)}
    </div>
    <Panel className="overflow-hidden p-0">
      {visible.map((t) => { const transfer = transferInfo(t); const purchase = isPurchase(t) ? purchaseInfo(t) : null; const payout = isPayout(t); const amount = big(t.amount_kr || "0"); return <button key={t.id} type="button" onClick={() => setSelected(t)} className="flex min-h-[72px] w-full items-center gap-3 border-b border-border/70 px-3 py-3 text-left transition last:border-0 hover:bg-secondary/30"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{readableLabel(t)}</p></div><div className="flex shrink-0 items-center gap-2"><span className={`text-sm font-semibold ${amount > 0n ? "text-success" : amount < 0n ? "text-destructive" : "text-muted-foreground"}`}>{displayAmount(t)}</span><ChevronRight className="size-4 text-muted-foreground" /></div></button>; })}
      {!visible.length ? <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><History className="size-4" /> Brak operacji dla wybranych filtrów.</div> : null}
    </Panel>
    {ordered.length > 5 ? <Button variant="outline" className="mt-3 w-full min-h-10" onClick={() => setFull((v) => !v)}>{full ? "Pokaż ostatnie 5" : `Pokaż pełną historię (${ordered.length})`}</Button> : null}
    <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}><DialogContent className="max-h-[88vh] max-w-lg overflow-y-auto">{selected ? <><DialogHeader><DialogTitle>{readableLabel(selected)}</DialogTitle><DialogDescription>{dateTime(selected.created_at)} · {kindName[selected.kind] ?? "Operacja"}</DialogDescription></DialogHeader>
      {isPurchase(selected) ? (() => { const p = purchaseInfo(selected); return <div className="space-y-3"><div className="rounded-xl border border-border bg-secondary/20 p-4"><p className="text-xs text-muted-foreground">CO KUPIONO</p><p className="mt-1 text-base font-semibold">{selected.label.replace(/^Zakup:\s*/i, "")}</p></div><div className="grid grid-cols-2 gap-2"><div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">ILOŚĆ</p><p className="mt-1 text-lg font-semibold">{units(p.qty)}</p></div><div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">CENA / SZT.</p><p className="mt-1 text-lg font-semibold">{fmtKR(p.unit.toString())}</p></div></div><div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4"><div className="flex justify-between gap-3"><span className="text-sm font-medium">Łącznie zapłacono</span><span className="font-semibold text-destructive">−{fmtKR(p.total.toString())}</span></div></div><div className="rounded-xl border p-4 text-sm"><div className="flex justify-between"><span>Data zakupu</span><span className="font-medium">{dateTime(selected.created_at)}</span></div><div className="mt-2 flex justify-between"><span>Status</span><span className="font-medium text-success">Zapisano w historii</span></div></div></div>; })()
      : isPayout(selected) ? (() => { const resources = payoutResources(selected); const money = payoutBreakdown(selected); return <div className="space-y-3 pb-1"><div className="rounded-2xl border border-primary/30 bg-primary/5 p-4"><p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">WYPŁATA DZIENNA</p><div className="mt-1 flex items-end justify-between gap-3"><p className="text-2xl font-semibold tracking-tight text-success">{big(selected.amount_kr || "0") > 0n ? "+" : ""}{fmtKRCompact(selected.amount_kr)}</p><span className="pb-1 text-xs text-muted-foreground">{dateTime(selected.created_at)}</span></div></div><div className="rounded-2xl border p-4"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold">Surowce z wypłaty</p><p className="mt-0.5 text-xs text-muted-foreground">Produkcja, zużycie i wynik netto</p></div><span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium">{resources.length} zas.</span></div><div className="mt-3 space-y-2">{resources.map((r) => <div key={r.key} className="rounded-xl bg-secondary/35 p-3"><div className="flex items-center justify-between gap-3"><span className="text-sm font-medium">{r.label}</span><span className={`text-sm font-semibold ${r.net >= 0n ? "text-success" : "text-destructive"}`}>{r.net > 0n ? "+" : r.net < 0n ? "−" : ""}{groupDigits((r.net >= 0n ? r.net : -r.net).toString())}</span></div><div className="mt-2 grid grid-cols-2 gap-2 text-xs"><div><span className="text-muted-foreground">Otrzymano</span><p className="mt-0.5 font-medium">+{groupDigits(r.produced.toString())}</p></div>{r.consumed > 0n ? <div><span className="text-muted-foreground">Zużyto</span><p className="mt-0.5 font-medium text-destructive">−{groupDigits(r.consumed.toString())}</p></div> : <div><span className="text-muted-foreground">Zużycie</span><p className="mt-0.5 font-medium">0</p></div>}</div></div>)}{!resources.length ? <div className="rounded-xl bg-secondary/35 p-3 text-sm text-muted-foreground">W tym cyklu nie zaksięgowano produkcji surowców.</div> : null}</div></div><div className="rounded-2xl border p-4"><p className="text-sm font-semibold">Rozliczenie KR</p><div className="mt-3 space-y-2 text-sm">{money.map((x) => <div key={x.key} className="flex justify-between gap-3"><span className="text-muted-foreground">{x.label}</span><span className="font-medium">{fmtKRCompact(x.value.toString())}</span></div>)}<div className="mt-3 flex justify-between border-t pt-3 font-semibold"><span>Wypłacono</span><span className="text-success">+{fmtKRCompact(selected.amount_kr)}</span></div></div></div>{resources.some((r) => r.consumed > 0n) ? <div className="rounded-xl border border-border bg-secondary/20 p-3 text-xs text-muted-foreground">Węgiel zużyty na utrzymanie został odjęty od produkcji w tym cyklu. Wynik pokazuje faktyczny bilans surowca po rozliczeniu.</div> : null}</div>; })()
      : isGiftReward(selected) ? (() => { const rewards = giftRewards(selected); return <div className="space-y-3"><div className="rounded-xl border border-primary/30 bg-primary/5 p-4"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">OTWORZONO WOREK PREZENTÓW</p><p className="mt-1 text-xl font-semibold">{rewards.length} {rewards.length === 1 ? "nagroda" : "nagrody"}</p><p className="mt-1 text-xs text-muted-foreground">{dateTime(selected.created_at)}</p></div>{rewards.length ? <div className="space-y-2"><p className="text-sm font-semibold">Otrzymane nagrody</p>{rewards.map((reward, index) => { const info = giftRewardInfo(reward); const type = reward.reward_type === "currency" ? "Waluta" : reward.reward_type === "building" ? "Budynek" : reward.reward_type === "regional_title" ? "Tytuł regionalny" : "Przedmiot"; return <div key={reward.id || index} className="rounded-xl border bg-secondary/20 p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-sm font-semibold">{reward.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{type}</p></div><span className="shrink-0 rounded-full bg-secondary px-2 py-1 text-xs">#{index + 1}</span></div>{info.length ? <div className="mt-2 space-y-1 border-t border-border/60 pt-2 text-sm">{info.map((line) => <p key={line} className="font-medium">{line}</p>)}</div> : null}</div>; })}</div> : <p className="rounded-xl bg-secondary/35 p-3 text-sm text-muted-foreground">Dane otrzymanych nagród nie są dostępne w tym wpisie historii.</p>}</div>; })()
      : isTransfer(selected) ? (() => { const transfer = transferInfo(selected)!; return <div className="space-y-3"><div className="rounded-xl border p-4"><p className="text-xs text-muted-foreground">TRANSFER</p><p className="mt-1 text-base font-semibold">{readableLabel(selected)}</p><p className="mt-1 text-xs text-muted-foreground">{dateTime(selected.created_at)}</p></div><div className="grid grid-cols-2 gap-2"><div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">ZASÓB</p><p className="mt-1 font-medium">{RESOURCE_NAMES[transfer.resource] ?? transfer.resource}</p></div><div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">ILOŚĆ</p><p className="mt-1 font-medium">{groupDigits(transfer.amount)}</p></div></div><div className="rounded-xl border p-4 text-sm"><div className="flex justify-between"><span>{transfer.direction === "out" ? "Odbiorca" : "Nadawca"}</span><span className="font-medium">{transfer.otherName}</span></div><div className="mt-2 flex justify-between"><span>Kierunek</span><span className="font-medium">{transfer.direction === "out" ? "Wysłano" : "Otrzymano"}</span></div></div></div>; })()
      : <div className="space-y-3"><div className="rounded-xl border p-4"><p className="text-xs text-muted-foreground">OPERACJA</p><p className="mt-1 font-semibold">{readableLabel(selected)}</p><p className="mt-1 text-xs text-muted-foreground">{dateTime(selected.created_at)}</p></div><div className="rounded-xl border p-4"><div className="flex justify-between"><span>Wartość</span><span className="font-semibold">{displayAmount(selected)}</span></div></div>{operationDetails(selected).length ? <div className="space-y-2"><p className="text-sm font-semibold">Szczegóły operacji</p>{operationDetails(selected).map(([key, value]) => <div key={key} className="flex flex-col gap-1 rounded-xl bg-secondary/35 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"><span className="text-muted-foreground">{detailLabel(key)}</span><span className="break-words font-medium sm:text-right">{detailValue(value)}</span></div>)}</div> : <p className="text-sm text-muted-foreground">Brak dodatkowych informacji o tej operacji.</p>}</div>}
    </> : null}</DialogContent></Dialog>
  </>);
}
