import { groupDigits, big } from "@/lib/format";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Panel } from "@/components/stat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  adminActiveRegionOccupationsQuery,
  countriesQuery,
  meQuery,
  occupiedRegionsQuery,
  regionsQuery,
  rpc,
  shopQuery,
} from "@/lib/api";
import type { RegionWithSlots, ShopItem } from "@/lib/api";
import { BUILDING_LABELS, RESOURCE_LABELS, fmtKR, units } from "@/lib/format";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/regiony")({
  head: () => ({
    meta: [
      { title: "Regiony — COUNTRY RP" },
      {
        name: "description",
        content: "Zarządzaj 9 slotami w każdym regionie: fabryki, wytwórnie i fortyfikacje.",
      },
      { property: "og:title", content: "Regiony — COUNTRY RP" },
      {
        property: "og:description",
        content: "Zarządzaj 9 slotami w każdym regionie: fabryki, wytwórnie i fortyfikacje.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Regions,
});

const RESOURCES = ["coal", "oil", "copper", "iron", "uranium"] as const;

function slotBlockReason(region: RegionWithSlots, item: ShopItem, winterPlacementCount = 0): string | null {
  const b = item.building!;
  const level = Number(b.split("_")[1]);
  const requiredUpgrade =
    b.startsWith("factory_") && level > 1
      ? `factory_${level - 1}`
      : b === "fort_2"
        ? "fort_1"
        : b === "fort_3"
          ? "fort_2"
          : null;
  const isUpgrade = !!requiredUpgrade && region.slots.some((slot) => slot.building === requiredUpgrade);
  const isFortification = b.startsWith("fort_");
  if (isFortification && b === "fort_1" && region.slots.some((slot) => slot.slot_index === 9)) {
    return "Slot 9 jest już zajęty";
  }
  if (!isFortification && !isUpgrade && region.slots.filter((slot) => slot.slot_index <= 8).length + winterPlacementCount >= 8) {
    return "Sloty 1–8 są pełne. Slot 9 jest zarezerwowany na fortyfikację";
  }
  if (b.startsWith("factory_")) {
    const level = Number(b.split("_")[1]);
    if (level > 1 && !region.slots.some((slot) => slot.building === `factory_${level - 1}`)) {
      return `Wymagany jest najpierw poziom ${level - 1}`;
    }
  }
  if (b === "fort_2" && !region.slots.some((slot) => slot.building === "fort_1")) {
    return "Wymagany jest najpierw Fort I";
  }
  if (b === "fort_3" && !region.slots.some((slot) => slot.building === "fort_2")) {
    return "Wymagany jest najpierw Fort II";
  }
  if (b.startsWith("mine_")) {
    const existing = region.slots.find((s) => s.building.startsWith("mine_"));
    if (existing && existing.building !== b) {
      return `W regionie stoją już wytwórnie: ${BUILDING_LABELS[existing.building]}`;
    }
    if (region.slots.filter((s) => s.building === b).length >= 3) {
      return "Limit 3 wytwórni tego surowca w regionie";
    }
  }
  if (b === "fort_1" && region.slots.some((s) => s.building.startsWith("fort_"))) {
    return "W regionie może stać tylko jedna fortyfikacja";
  }
  if (region.slots.filter((slot) => slot.slot_index <= 8).length >= 8 && !isUpgrade && !isFortification) return "Brak wolnych slotów budowlanych";
  return null;
}

function Regions() {
  const { data: me } = useQuery(meQuery);
  const { data: countries } = useQuery({ ...countriesQuery, enabled: !!me?.isAdmin });
  const { data: shop } = useQuery(shopQuery);
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const countryId = selected ?? me?.countryId ?? null;
  const { data: regions } = useQuery(regionsQuery(countryId));
  const { data: winterRegionTitles } = useQuery({
    queryKey: ["winter_region_titles", countryId],
    enabled: !!countryId && !!regions?.length,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("winter_fest_region_titles")
        .select("region_id,title_name")
        .in("region_id", (regions ?? []).map((region) => region.id));
      if (error) throw error;
      return (data ?? []) as Array<{ region_id: string; title_name: string }>;
    },
  });
  const { data: winterPlacements } = useQuery({
    queryKey: ["winter_region_placements", countryId],
    enabled: !!countryId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("winter_fest_placements")
        .select("id,region_id,item_id,production_per_day,production_currency,placed_at")
        .eq("country_id", countryId!)
        .eq("event_id", "winter_fest_2026")
        .order("placed_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Array<{id:string;region_id:string;item_id:string;production_per_day:string|number;production_currency:string;placed_at:string}>;
    },
  });
  const { data: occupiedRegions } = useQuery(occupiedRegionsQuery(me?.countryId));
  const { data: activeOccupations } = useQuery({ ...adminActiveRegionOccupationsQuery(), enabled: !!me?.isAdmin });
  const country = countries?.find((c) => c.country_id === countryId);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [buildFor, setBuildFor] = useState<RegionWithSlots | null>(null);
  const [renameFor, setRenameFor] = useState<RegionWithSlots | null>(null);
  const [regionName, setRegionName] = useState("");
  const [occupied, setOccupied] = useState<{ id: string; building: string; region: string } | null>(
    null,
  );

  const build = useMutation({
    mutationFn: (v: { regionId: string; index: number; code: string }) => {
      const region = (regions ?? []).find((candidate) => candidate.id === v.regionId);
      const building = (shop ?? []).find((candidate) => candidate.code === v.code)?.building;

      if (region && building) {
        let required: string | null = null;
        if (building.startsWith("factory_")) {
          const level = Number(building.split("_")[1]);
          if (level > 1) required = `factory_${level - 1}`;
        } else if (building === "fort_2") {
          required = "fort_1";
        } else if (building === "fort_3") {
          required = "fort_2";
        }

        if (required) {
          const existing = region.slots.find((slot) => slot.building === required);
          if (!existing) throw new Error(`W tym regionie wymagany jest najpierw ${required.replace("_", " ")}`);
          return rpc("upgrade_building_in_slot", {
            p_region_id: region.id,
            p_slot_index: existing.slot_index,
            p_item_code: v.code,
          });
        }
      }

      return rpc("build_in_slot", {
        p_region_id: v.regionId,
        p_slot_index: v.index,
        p_item_code: v.code,
      });
    },
    onSuccess: () => {
      toast.success("Obiekt wybudowany");
      setBuildFor(null);
      void queryClient.invalidateQueries({ queryKey: ["regions"] });
    void queryClient.invalidateQueries({ queryKey: ["country_stats"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rename = useMutation({
    mutationFn: () => {
      if (!renameFor) throw new Error("Nie wybrano regionu");
      return rpc("rename_region", { p_region_id: renameFor.id, p_name: regionName });
    },
    onSuccess: () => {
      toast.success("Nazwa regionu została zmieniona");
      setRenameFor(null);
      setRegionName("");
      void queryClient.invalidateQueries({ queryKey: ["regions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const demolish = useMutation({
    mutationFn: (slotId: string) => rpc("demolish_slot", { p_slot_id: slotId }),
    onSuccess: () => {
      toast.success("Obiekt rozebrany");
      setOccupied(null);
      void queryClient.invalidateQueries({ queryKey: ["regions"] });
      void queryClient.invalidateQueries({ queryKey: ["country_stats"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const buildings = (shop ?? []).filter((i) => i.building);

  function usedSlotIndexes(region: RegionWithSlots): Set<number> {
    const used = new Set(region.slots.filter((s) => s.slot_index <= 8).map((s) => s.slot_index));
    const placed = (winterPlacements ?? []).filter((p) => p.region_id === region.id);
    for (const _placement of placed) {
      for (let i = 1; i <= 8; i++) {
        if (!used.has(i)) { used.add(i); break; }
      }
    }
    return used;
  }

  function firstFreeSlot(region: RegionWithSlots): number | null {
    const used = usedSlotIndexes(region);
    for (let i = 1; i <= 8; i++) if (!used.has(i)) return i;
    return null;
  }

  return (
    <AppShell
      me={me ?? null}
      title="Regiony"
      subtitle={country ? `${country.name} — 9 slotów w regionie` : undefined}
    >
      {me?.isAdmin ? (
        <div className="mb-4 max-w-xs">
          <Select value={countryId ?? ""} onValueChange={(v) => setSelected(v)}>
            <SelectTrigger>
              <SelectValue placeholder="Wybierz państwo" />
            </SelectTrigger>
            <SelectContent>
              {(countries ?? []).map((c) => (
                <SelectItem key={c.country_id} value={c.country_id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <div className="region-overview">
        <div>
          <p className="label-hud">Terytorium</p>
          <h2 className="mt-1 text-xl font-semibold">Zarządzanie regionami</h2>
          <p className="mt-1 text-sm text-muted-foreground">Rozbudowuj infrastrukturę, kontroluj sloty i utrzymuj obronę każdego regionu.</p>
        </div>
        <div className="region-overview-count"><span>REGIONY</span><strong>{regions?.length ?? 0}</strong></div>
      </div>

      {!countryId ? (
        <Panel className="p-4">
          <p className="text-muted-foreground text-sm">
            Nie masz przypisanego państwa — poproś administratora gry.
          </p>
        </Panel>
      ) : null}

      {occupiedRegions?.length ? (
        <div className="mb-4 space-y-2">
          <p className="label-hud">OKUPOWANE REGIONY</p>
          {occupiedRegions.map((r) => {
            const effects = (r.slots ?? []).reduce((acc, slot) => {
              const item = (shop ?? []).find((shopItem) => shopItem.building === slot.building);
              if (!item) return acc;
              acc.kr += big(item.income_kr ?? "0");
              if (item.produces) acc.resources[item.produces] = (acc.resources[item.produces] ?? 0n) + big(item.produces_amount ?? "0");
              acc.coalUpkeep += big(item.upkeep_coal ?? "0");
              return acc;
            }, { kr: 0n, coalUpkeep: 0n, resources: {} as Record<string, bigint> });
            return (
              <Panel key={r.id} className="border-destructive/40 bg-destructive/5 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><p className="text-sm font-semibold">{r.name} (okupowany)</p><p className="text-xs text-muted-foreground">OKUPOWANY przez {r.occupier_country_name} · od {new Date(r.occupied_at).toLocaleString("pl-PL")}</p></div>
                  <span className="text-xs font-semibold text-destructive">NIE JEST POD TWOJĄ KONTROLĄ</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="border border-border bg-secondary/30 p-2"><p className="label-hud">TRACISZ KR</p><p className="num mt-1 text-sm text-destructive">−{fmtKR(effects.kr.toString())} / doba</p></div>
                  {Object.entries(effects.resources).map(([resource, value]) => <div key={resource} className="border border-border bg-secondary/30 p-2"><p className="label-hud">TRACISZ {RESOURCE_LABELS[resource] ?? resource}</p><p className="num mt-1 text-sm text-destructive">−{groupDigits(value.toString())} / doba</p></div>)}
                  {effects.coalUpkeep > 0n ? <div className="border border-border bg-secondary/30 p-2"><p className="label-hud">ZUŻYCIE WĘGLA</p><p className="num mt-1 text-sm text-muted-foreground">−{groupDigits(effects.coalUpkeep.toString())} / doba</p></div> : null}
                </div>
              </Panel>
            );
          })}
        </div>
      ) : null}

      <div className="space-y-4">
        {[...(regions ?? [])]
          .sort((a, b) => {

            const aEconomic = a.id === regions?.[0]?.id;

            const bEconomic = b.id === regions?.[0]?.id;

            if (aEconomic !== bEconomic) return Number(bEconomic) - Number(aEconomic);

            const aOccupied = activeOccupations?.some((occupation) => occupation.region_id === a.id) ?? false;

            const bOccupied = activeOccupations?.some((occupation) => occupation.region_id === b.id) ?? false;

            if (aOccupied !== bOccupied) return Number(aOccupied) - Number(bOccupied);

            return 0;

          })
          .map((r) => {
          const open = expanded === r.id;
          const regionWinterPlacements = (winterPlacements ?? []).filter((p) => p.region_id === r.id);
          const regularWinterPlacements = regionWinterPlacements.filter((placement) => !["nuclear_plant","snow_power_plant"].includes(placement.item_id));
          const specialWinterPlacement = regionWinterPlacements.some((placement) => ["nuclear_plant","snow_power_plant"].includes(placement.item_id));
          const free = 8 - r.slots.filter((slot) => slot.slot_index <= 8).length - regularWinterPlacements.length;
          const occupiedSlotCount = r.slots.length + regionWinterPlacements.length;
          const winterSlotNumbers: number[] = [];
          const used = new Set(r.slots.filter((slot) => slot.slot_index <= 8).map((slot) => slot.slot_index));
          for (const _placement of regularWinterPlacements) {
            for (let i = 1; i <= 8; i++) if (!used.has(i)) { used.add(i); winterSlotNumbers.push(i); break; }
          }
          return (
            <Panel key={r.id} className="p-0">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-2 sm:p-3">
                <Button
                  variant="ghost"
                  aria-expanded={open}
                  onClick={() => setExpanded(open ? null : r.id)}
                  className="grid h-auto w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 px-3 py-3 text-left hover:bg-secondary/35 hover:text-foreground"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {r.name}
                      {winterRegionTitles?.some((title) => title.region_id === r.id) ? " · Tytuł „Władca Zimy”" : ""}
                      {r.id === regions?.[0]?.id ? " (ekonomia)" : ""}
                      {activeOccupations?.some((occupation) => occupation.region_id === r.id)
                        ? " (okupowany)"
                        : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-right">
                    <span
                      className={`num block text-sm ${occupiedSlotCount === 0 ? "text-inactive" : "text-primary"}`}
                    >
                      SLOTY {occupiedSlotCount}/9
                    </span>
                    <span
                      className={`num block text-[11px] ${r.aa_defense === "0" ? "text-inactive" : "text-info"}`}
                    >
                      {units(r.aa_defense)} OPL
                    </span>
                  </span>
                  <ChevronDown
                    className={`text-muted-foreground size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
                    strokeWidth={1.5}
                  />
                </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-label="Zmień nazwę regionu"
                    onClick={(event) => {
                      event.stopPropagation();
                      setRenameFor(r);
                      setRegionName(r.name);
                    }}
                  >
                    <Pencil className="size-4" strokeWidth={1.5} />
                  </Button>
              </div>

              {open ? (
                <div className="border-border/70 border-t p-3">
                  <div className="divide-border/70 divide-y">
                    {r.slots.map((s) => (
                      <div
                        key={s.id}
                        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2"
                      >
                        <span className="num text-inactive text-xs">{s.slot_index}</span>
                        <p className="truncate text-sm">{BUILDING_LABELS[s.building]}</p>
                        <button
                          className="text-inactive hover:text-destructive shrink-0"
                          onClick={() =>
                            setOccupied({ id: s.id, building: s.building, region: r.name })
                          }
                        >
                          <Trash2 className="size-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    ))}
                    {regionWinterPlacements.map((placement) => {
                      const isSpecial = ["nuclear_plant","snow_power_plant"].includes(placement.item_id);
                      const normalIndex = regularWinterPlacements.findIndex((item) => item.id === placement.id);
                      const label = placement.item_id === "gift_factory" ? "Fabryka prezentów"
                        : placement.item_id === "coal_factory" ? "Świąteczna wytwórnia węgla"
                        : placement.item_id === "nuclear_plant" ? "Elektrownia atomowa"
                        : placement.item_id === "snow_power_plant" ? "Elektrownia śnieżna" : placement.item_id;
                      return <div key={placement.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2">
                        <span className="num text-inactive text-xs">{isSpecial ? 9 : winterSlotNumbers[normalIndex]}</span>
                        <p className="truncate text-sm">{label}</p>
                      </div>;
                    })}
                    {!r.slots.some((slot) => slot.slot_index === 9) && !specialWinterPlacement ? (
                      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 py-2 text-muted-foreground">
                        <span className="num text-xs">9</span>
                        <p className="text-sm">Slot specjalny</p>
                      </div>
                    ) : null}
                    {r.slots.length === 0 && regionWinterPlacements.length === 0 ? (
                      <p className="text-inactive py-2 text-xs">Region jest pusty.</p>
                    ) : null}
                  </div>
                  <Button
                    className="mt-3 w-full"
                    onClick={() => setBuildFor(r)}
                  >
                    <Plus className="mr-1.5 size-4" strokeWidth={1.5} />
                    {free === 0 ? "Ulepsz obiekt" : "Zbuduj / ulepsz obiekt"}
                  </Button>
                </div>
              ) : null}
            </Panel>
          );
        })}
      </div>

      {regions && regions.length === 0 && countryId ? (
        <Panel className="p-4">
          <p className="text-muted-foreground text-sm">
            To państwo nie ma jeszcze regionów. Administrator dodaje je w panelu.
          </p>
        </Panel>
      ) : null}

      <Drawer open={!!buildFor} onOpenChange={(o) => !o && setBuildFor(null)}>
        <DrawerContent className="max-h-[85vh]">
          <DrawerHeader>
            <DrawerTitle className="tracking-[0.14em] uppercase">
              Budowa — {buildFor?.name}
            </DrawerTitle>
          </DrawerHeader>
          <div className="space-y-2 overflow-y-auto px-4 pb-8">
            {buildings.map((item) => {
              const reason = buildFor ? slotBlockReason(buildFor, item, (winterPlacements ?? []).filter((p) => p.region_id === buildFor.id && !["nuclear_plant","snow_power_plant"].includes(p.item_id)).length) : null;
              const tooPoor = country ? big(country.balance) < big(item.cost_kr) : false;
              const blocked = !!reason || tooPoor;
              return (
                <button
                  key={item.code}
                  disabled={blocked || build.isPending}
                  onClick={() => {
                    if (!buildFor) return;
                    const building = item.building ?? "";
                    const level = Number(building.split("_")[1]);
                    const required =
                      building.startsWith("factory_") && level > 1
                        ? `factory_${level - 1}`
                        : building === "fort_2"
                          ? "fort_1"
                          : building === "fort_3"
                            ? "fort_2"
                            : null;
                    const upgradeSlot = required
                      ? buildFor.slots.find((slot) => slot.building === required)
                      : null;
                    const index = upgradeSlot?.slot_index ?? (building.startsWith("fort_") ? 9 : firstFreeSlot(buildFor));
                    if (!index) {
                      return;
                    }
                    build.mutate({ regionId: buildFor.id, index, code: item.code });
                  }}
                  className={`panel w-full p-3 text-left ${blocked ? "opacity-45" : "hover:border-primary/60"}`}
                >
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <p className="truncate text-sm font-semibold">{item.name}</p>
                    <p className="num text-primary shrink-0 text-xs">{fmtKR(item.cost_kr)}</p>
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs">{item.description}</p>
                  {big(item.income_kr) > 0n ? (
                    <p className="text-success mt-1 text-xs">+{fmtKR(item.income_kr)} / doba</p>
                  ) : null}
                  {item.produces ? (
                    <p className="text-success mt-1 text-xs">
                      +{groupDigits(item.produces_amount)}{" "}
                      {RESOURCE_LABELS[item.produces] ?? item.produces} / doba
                    </p>
                  ) : null}
                  {big(item.cost_iron) > 0n ? (
                    <p className="text-muted-foreground mt-1 text-xs uppercase">
                      Żelazo: <span className="num">{groupDigits(item.cost_iron)}</span>
                    </p>
                  ) : null}
                  {reason && reason !== "Brak wolnych slotów" ? <p className="text-destructive mt-1 text-xs">{reason}</p> : null}
                  {!reason && tooPoor ? (
                    <p className="text-destructive mt-1 text-xs">Za mało KR w skarbcu</p>
                  ) : null}
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      <Dialog open={!!renameFor} onOpenChange={(o) => !o && !rename.isPending && setRenameFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Zmień nazwę regionu</DialogTitle>
            <DialogDescription>Nowa nazwa będzie widoczna dla wszystkich graczy.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            rename.mutate();
          }}>
            <Input
              value={regionName}
              onChange={(event) => setRegionName(event.target.value)}
              minLength={2}
              maxLength={60}
              autoFocus
              disabled={rename.isPending}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <Button type="button" variant="outline" onClick={() => setRenameFor(null)} disabled={rename.isPending}>
                Anuluj
              </Button>
              <Button type="submit" disabled={rename.isPending || regionName.trim().length < 2}>
                {rename.isPending ? "Zapisywanie…" : "Zapisz nazwę"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!occupied} onOpenChange={(o) => !o && setOccupied(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{occupied ? BUILDING_LABELS[occupied.building] : ""}</DialogTitle>
            <DialogDescription>
              {occupied?.region} — przed pierwszym rozliczeniem dobowym: zwrot 100%. Po 24 godzinach, jeśli obiekt nie został jeszcze rozliczony: zwrot 75%. Po rozliczeniu dobowym: brak zwrotu.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setOccupied(null)}>
              Anuluj
            </Button>
            <Button
              variant="destructive"
              className="flex-1"
              disabled={demolish.isPending}
              onClick={() => occupied && demolish.mutate(occupied.id)}
            >
              Rozbierz
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
