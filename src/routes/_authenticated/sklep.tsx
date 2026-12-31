import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Panel, SectionTitle } from "@/components/stat";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { countriesQuery, meQuery, publicCountryQuery, regionsQuery, rpc, shopQuery } from "@/lib/api";
import type { RegionWithSlots, ShopItem } from "@/lib/api";
import { groupDigits, BUILDING_LABELS, RESOURCE_LABELS, fmtKR, fmtKRCompact, fmtNum, kr, units } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/sklep")({
  head: () => ({
    meta: [
      { title: "Sklep — COUNTRY RP" },
      {
        name: "description",
        content: "Kup fabryki, wytwórnie, wojsko i obronę przeciwlotniczą za KR i surowce.",
      },
      { property: "og:title", content: "Sklep — COUNTRY RP" },
      {
        property: "og:description",
        content: "Kup fabryki, wytwórnie, wojsko i obronę przeciwlotniczą za KR i surowce.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Shop,
});

const RESOURCES = ["coal", "oil", "copper", "iron", "uranium"] as const;
type Resource = (typeof RESOURCES)[number];

function unitCost(item: ShopItem, r: Resource): number {
  return Number(item[`cost_${r}` as keyof ShopItem] as string);
}

function buildBlockReason(region: RegionWithSlots, building: string): string | null {
  const level = Number(building.split("_")[1]);
  const requiredUpgrade =
    building.startsWith("factory_") && level > 1
      ? `factory_${level - 1}`
      : building === "fort_2"
        ? "fort_1"
        : building === "fort_3"
          ? "fort_2"
          : null;
  const isUpgrade = !!requiredUpgrade && region.slots.some((slot) => slot.building === requiredUpgrade);
  if (building !== "aa" && region.slots.length >= 9 && !isUpgrade) return "Brak wolnych slotów";
  if (building.startsWith("mine_")) {
    const existing = region.slots.find((s) => s.building.startsWith("mine_"));
    if (existing && existing.building !== building) {
      return `W regionie stoją wytwórnie: ${BUILDING_LABELS[existing.building]}`;
    }
    if (region.slots.filter((s) => s.building === building).length >= 3) {
      return "Limit 3 wytwórni tego surowca";
    }
  }
  if (building.startsWith("fort_")) {
    const level = Number(building.split("_")[1]);
    const existingFort = region.slots.find((s) => s.building.startsWith("fort_"));
    if (level === 1 && existingFort) return "Region ma już fortyfikację";
    if (level > 1) {
      const required = `fort_${level - 1}`;
      if (!region.slots.some((s) => s.building === required)) {
        return `Wymagany jest najpierw Fort ${level - 1}`;
      }
    }
  }
  return null;
}

function firstFreeSlot(region: RegionWithSlots): number | null {
  for (let i = 1; i <= 9; i++) {
    if (!region.slots.some((s) => s.slot_index === i)) return i;
  }
  return null;
}

function Shop() {
  const { data: me } = useQuery(meQuery);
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
  const { data: countries } = useQuery({
    ...countriesQuery,
    enabled: !!me?.isAdmin,
  });
  const { data: shop } = useQuery(shopQuery);
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const countryId = selected ?? me?.countryId ?? null;
  const { data: country } = useQuery(publicCountryQuery(countryId));
  const { data: regions } = useQuery(regionsQuery(countryId));
  const [item, setItem] = useState<ShopItem | null>(null);
  useEffect(() => {
    if (winterFestAccess.data === false && item?.code === "nuclear_plant") {
      setItem(null);
    }
  }, [winterFestAccess.data, item]);
  const [regionId, setRegionId] = useState<string | null>(null);
  const [factoryTargets, setFactoryTargets] = useState<Array<{ region_id: string; slot_index: number }>>([]);
  const [qtyText, setQtyText] = useState("1");
  const qty = Math.max(1, Math.floor(Number(qtyText) || 0) || 1);

  const isBuilding = !!item?.building;
  const isSingleMilitary = item?.code === "soldiers" || item?.code === "tanks" || item?.code === "nuclear_plant";
  const isFactory = !!item?.building?.startsWith("factory_");
  const isMine = !!item?.building?.startsWith("mine_");
  const isBulkPlacement = isFactory || isMine;
  const region = (regions ?? []).find((r) => r.id === regionId) ?? null;

  function itemName(i: ShopItem) {
    return i.name;
  }

  function openItem(i: ShopItem) {
    setItem(i);
    setQtyText("1");
    setRegionId(null);
    setFactoryTargets([]);
  }

  const buy = useMutation({
    mutationFn: async (v: {
      item: ShopItem;
      qty: number;
      targets: Array<{ region_id: string; slot_index: number }>;
    }) => {
      if (v.item.code === "nuclear_plant") {
        return rpc("purchase_nuclear_plant", { p_idempotency_key: crypto.randomUUID() });
      }
      if (v.item.building?.startsWith("factory_")) {
        if (!v.targets.length) throw new Error("Wybierz przynajmniej jedno miejsce");
        return rpc("build_factories_batch", {
          p_item_code: v.item.code,
          p_targets: v.targets,
        });
      }
      if (v.item.building?.startsWith("mine_")) {
        if (!v.targets.length) throw new Error("Wybierz przynajmniej jedno miejsce");
        return rpc("build_mines_batch", {
          p_item_code: v.item.code,
          p_targets: v.targets,
        });
      }
      if (v.item.building) {
        if (!region) throw new Error("Wybierz region");
        if (v.item.building.startsWith("factory_") || v.item.building.startsWith("fort_")) {
          const level = Number(v.item.building.split("_")[1]);
          if (level > 1) {
            const required = v.item.building.startsWith("fort_") ? `fort_${level - 1}` : `factory_${level - 1}`;
            const existing = region.slots.find((slot) => slot.building === required);
            if (!existing) {
              throw new Error(
                v.item.building.startsWith("fort_")
                  ? `W tym regionie wymagany jest najpierw Fort ${level - 1}`
                  : `W tym regionie wymagany jest najpierw poziom ${level - 1}`,
              );
            }
            return rpc("upgrade_building_in_slot", {
              p_region_id: region.id,
              p_slot_index: existing.slot_index,
              p_item_code: v.item.code,
            });
          }
        }
        const index = firstFreeSlot(region);
        if (!index) throw new Error("Region nie ma wolnych slotów");
        return rpc("build_in_slot", {
          p_region_id: region.id,
          p_slot_index: index,
          p_item_code: v.item.code,
        });
      }
      if (v.item.code === "aa") {
        if (!regionId) throw new Error("Wybierz region obrony");
        return rpc("purchase_aa", { p_country_id: countryId, p_region_id: regionId, p_qty: v.qty });
      }
      return rpc("purchase_unit", {
        p_country_id: countryId,
        p_item_code: v.item.code,
        p_qty: v.item.code === "soldiers" || v.item.code === "tanks" ? 1 : v.qty,
      });
    },
    onSuccess: () => {
      toast.success("Zakup zrealizowany");
      setItem(null);
      setQtyText("1");
      setFactoryTargets([]);
      void queryClient.invalidateQueries({ queryKey: ["country_stats"] });
      void queryClient.invalidateQueries({ queryKey: ["regions"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const allItems = (shop ?? []).filter((i) => i.code !== "nuclear_plant" || winterFestAccess.data === true);
  const factories = allItems.filter((i) => i.building?.startsWith("factory_"));
  const mines = allItems.filter((i) => i.building?.startsWith("mine_"));
  const forts = allItems.filter((i) => i.building?.startsWith("fort_"));
  const nuclearPlants = allItems.filter((i) => i.code === "nuclear_plant");
  const units_ = allItems.filter((i) => !i.building && i.code !== "nuclear_plant");

  const ownedByBuilding = new Map<string, number>();
  for (const r of regions ?? []) {
    for (const s of r.slots) {
      ownedByBuilding.set(s.building, (ownedByBuilding.get(s.building) ?? 0) + 1);
    }
  }

  // Braki dla aktualnie wybranego produktu i ilości
  const effectiveQty = isBulkPlacement ? factoryTargets.length : isBuilding || isSingleMilitary ? 1 : qty;
  const needKr = item ? Number(item.cost_kr) * effectiveQty : 0;
  const haveKr = Number(country?.balance ?? 0);
  const krShort = item ? haveKr < needKr : false;
  const resourceRows = item
    ? RESOURCES.filter((r) => unitCost(item, r) > 0).map((r) => {
        const need = unitCost(item, r) * effectiveQty;
        const have = Number((country?.[r] as string) ?? 0);
        return { r, need, have, missing: have < need };
      })
    : [];
  function levelLock(i: ShopItem): string | null {
    if (!i.building?.startsWith("factory_")) return null;
    const level = Number(i.building.split("_")[1]);
    if (level <= 1) return null;
    const required = `factory_${level - 1}`;
    if (!ownedByBuilding.has(required)) {
      return `Wymagany poziom ${level - 1}`;
    }
    return null;
  }

  const isFactoryUpgrade =
    !!item?.building &&
    item.building.startsWith("factory_") &&
    Number(item.building.split("_")[1]) > 1;

  const upgradeTarget =
    item?.building && region
      ? (() => {
          const level = item.building.startsWith("factory_")
            ? Number(item.building.split("_")[1])
            : 0;
          const required =
            level > 1
              ? `factory_${level - 1}`
              : item.building === "fort_2"
                ? "fort_1"
                : item.building === "fort_3"
                  ? "fort_2"
                  : null;
          return required
            ? region.slots.find((slot) => slot.building === required) ?? null
            : null;
        })()
      : null;

  const blockReason =
    item?.building && region && !isBulkPlacement
      ? upgradeTarget
        ? null
        : buildBlockReason(region, item.building) ?? levelLockForRegion(region, item.building)
      : null;
  const cannotBuy =
    !country ||
    krShort ||
    resourceRows.some((x) => x.missing) ||
    !!blockReason ||
    (isBuilding && !isBulkPlacement && !region) ||
    (isBulkPlacement && factoryTargets.length === 0) ||
    (item?.code === "aa" && !regionId);

  function levelLockForRegion(selectedRegion: RegionWithSlots, building: string): string | null {
    if (!building.startsWith("factory_")) return null;
    const level = Number(building.split("_")[1]);
    if (level <= 1) return null;
    const required = `factory_${level - 1}`;
    if (!selectedRegion.slots.some((slot) => slot.building === required)) {
      return `W tym regionie wymagany jest najpierw poziom ${level - 1}`;
    }
    return null;
  }

  function itemCannotBuy(i: ShopItem): boolean {
    if (!country) return true;

    const itemKr = Number(i.cost_kr);
    if (haveKr < itemKr) return true;

    const missingResource = RESOURCES.some((r) => {
      const need = unitCost(i, r);
      return need > 0 && Number((country[r] as string) ?? 0) < need;
    });
    if (missingResource) return true;

    if (i.code === "aa") {
      return !(regions ?? []).some((r) => !buildBlockReason(r, "aa"));
    }

    if (i.building) {
      const isFactoryUpgrade =
        i.building.startsWith("factory_") && Number(i.building.split("_")[1]) > 1;
      if (isFactoryUpgrade) {
        return !(regions ?? []).some((r) => !levelLockForRegion(r, i.building!));
      }
      return !(regions ?? []).some(
        (r) => !buildBlockReason(r, i.building!) && !levelLockForRegion(r, i.building!),
      );
    }

    return false;
  }

  function ItemCard({ i }: { i: ShopItem }) {
    const cannotBuyItem = itemCannotBuy(i);

    return (
      <Panel className="shop-card flex h-full flex-col p-6">
        <div className="flex flex-col items-start gap-3">
          <p className="text-lg font-semibold">{itemName(i)}</p>
          <p className="num text-primary text-xl">{fmtKR(i.cost_kr)}</p>
        </div>
        {levelLock(i) ? <p className="mt-3 text-xs font-semibold text-destructive">{levelLock(i)}</p> : null}
        <div className="mt-5 flex-1 space-y-2 border-t border-border pt-4 text-sm">
          {RESOURCES.filter((r) => unitCost(i, r) > 0).map((r) => (
            <p key={r} className="text-muted-foreground uppercase">
              {RESOURCE_LABELS[r]}:{" "}
              <span className="num text-foreground">{groupDigits(unitCost(i, r))}</span>
            </p>
          ))}
          {i.code === "nuclear_plant" ? (
            <p className="text-muted-foreground">Slot specjalny nr 9 · Zużywa 50 uranu / doba · Produkuje 1 BLN KR / doba</p>
          ) : null}
          {Number(i.income_kr) > 0 ? (
            <p className="text-success">+{fmtKR(i.income_kr)} / doba</p>
          ) : null}
          {Number(i.upkeep_coal) > 0 ? (
            <p className="text-destructive">-{groupDigits(i.upkeep_coal)} węgla / doba</p>
          ) : null}
          {i.produces ? (
            <p className="text-success">
              +{groupDigits(i.produces_amount)} {RESOURCE_LABELS[i.produces] ?? i.produces} / doba
            </p>
          ) : null}
        </div>
        <Button
          className="mt-4 w-full"
          disabled={!countryId || cannotBuyItem}
          onClick={() => openItem(i)}
        >
          {cannotBuyItem ? "Niedostępne" : "Kup"}
        </Button>
      </Panel>
    );
  }

  return (
    <AppShell
      me={me ?? null}
      title="Sklep"
      subtitle={country ? `${country.name} — ${fmtKR(country.balance)}` : undefined}
    >
      {me?.isAdmin ? (
        <div className="mb-5 max-w-xs">
          <Select value={countryId ?? ""} onValueChange={setSelected}>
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

      {!countryId ? (
        <Panel className="p-5">
          <p className="text-muted-foreground text-sm">
            Nie masz przypisanego państwa — zakupy będą możliwe po przypisaniu.
          </p>
        </Panel>
      ) : null}

      <SectionTitle>Fabryki</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {factories.map((i) => (
          <ItemCard key={i.code} i={i} />
        ))}
      </div>

      <SectionTitle>Wytwórnie surowców</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {mines.map((i) => (
          <ItemCard key={i.code} i={i} />
        ))}
      </div>

      {nuclearPlants.length ? (
        <>
          <SectionTitle>Elektrownie</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {nuclearPlants.map((i) => <ItemCard key={i.code} i={i} />)}
          </div>
        </>
      ) : null}

      <SectionTitle>Rakiety, OPL i wojsko</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {units_.map((i) => (
          <ItemCard key={i.code} i={i} />
        ))}
      </div>

      <SectionTitle
        action={
          <Link to="/regiony" className="text-primary shrink-0 text-xs">
            Regiony
          </Link>
        }
      >
        Fortyfikacje
      </SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {forts.map((i) => (
          <ItemCard key={i.code} i={i} />
        ))}
      </div>

      <Dialog open={!!item} onOpenChange={(o) => !o && setItem(null)}>
        <DialogContent className="purchase-confirm-dialog max-h-[85vh] overflow-y-auto rounded-xl">
          <DialogHeader>
            <DialogTitle className="tracking-[0.14em] uppercase">
            {isFactoryUpgrade ? "Potwierdzenie ulepszenia" : "Potwierdzenie zakupu"}
          </DialogTitle>
            <DialogDescription>{item ? itemName(item) : ""}</DialogDescription>
          </DialogHeader>
          {item ? (
            <div className="space-y-4">
              {!isBuilding && !isSingleMilitary ? (
                <div className="space-y-2">
                  <label htmlFor="qty" className="label-hud">
                    Ilość
                  </label>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setQtyText(String(Math.max(1, qty - 1)))}
                    >
                      −
                    </Button>
                    <Input
                      id="qty"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={qtyText}
                      onChange={(e) => setQtyText(e.target.value)}
                      onBlur={() => setQtyText(String(qty))}
                      className="num text-center"
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setQtyText(String(qty + 1))}
                    >
                      +
                    </Button>
                  </div>
                </div>
              ) : null}

              {isBuilding || item.code === "aa" ? (
                <div className="space-y-3">
                  <div>
                    <p className="label-hud">
                      {isBuilding ? "Wybierz region budowy" : "Wybierz region obrony"}
                    </p>
                    {!item.building?.startsWith("factory_") ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Podgląd pokazuje układ wszystkich regionów i wszystkie 9 slotów.
                        Przy ulepszeniach od razu widać, gdzie znajduje się wymagany poziom.
                      </p>
                    ) : null}
                  </div>

                  <div className="grid gap-2">
                    {(regions ?? []).map((r) => {
                      const building = item.building ?? "";
                      const level = building.startsWith("factory_")
                        ? Number(building.split("_")[1])
                        : 0;
                      const required =
                        level > 1
                          ? `factory_${level - 1}`
                          : building === "fort_2"
                            ? "fort_1"
                            : building === "fort_3"
                              ? "fort_2"
                              : null;
                      const upgradeSlot = required
                        ? r.slots.find((slot) => slot.building === required) ?? null
                        : null;
                      const regionBlock = isBuilding
                        ? buildBlockReason(r, building) ?? levelLockForRegion(r, building)
                        : null;
                      const selectable = isBuilding
                        ? !!upgradeSlot || !regionBlock
                        : !buildBlockReason(r, "aa");
                      const selectedRegion = regionId === r.id;

                      if (isBulkPlacement) {
                        const factoryRequired = level > 1 ? `factory_${level - 1}` : null;
                        const factoryRegionBlocked =
                          buildBlockReason(r, building) ?? levelLockForRegion(r, building);
                        return (
                          <div key={r.id} className="rounded-lg border border-border bg-background/30 p-3">
                            <p className="mb-3 font-semibold">{r.name}</p>
                            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                              {Array.from({ length: 9 }, (_, index) => {
                                const slotIndex = index + 1;
                                const slot = r.slots.find((candidate) => candidate.slot_index === slotIndex);
                                const isUpgradeSlot = !!factoryRequired && slot?.building === factoryRequired;
                                const available = factoryRequired
                                  ? isUpgradeSlot
                                  : !slot && !factoryRegionBlocked;
                                const selectedTarget = factoryTargets.some(
                                  (target) => target.region_id === r.id && target.slot_index === slotIndex,
                                );
                                return (
                                  <button
                                    key={slotIndex}
                                    type="button"
                                    aria-label={`${r.name}, slot ${slotIndex}: ${slot ? BUILDING_LABELS[slot.building] ?? slot.building : "Pusty"}${isUpgradeSlot ? ", miejsce ulepszenia" : ""}`}
                                    aria-pressed={selectedTarget}
                                    disabled={!available || (!selectedTarget && factoryTargets.length >= 500)}
                                    onClick={() =>
                                      setFactoryTargets((current) =>
                                        selectedTarget
                                          ? current.filter(
                                              (target) =>
                                                !(target.region_id === r.id && target.slot_index === slotIndex),
                                            )
                                          : current.length < 500
                                            ? [...current, { region_id: r.id, slot_index: slotIndex }]
                                            : current,
                                      )
                                    }
                                    className={[
                                      "min-h-12 rounded-md border text-sm font-semibold transition-colors",
                                      selectedTarget
                                        ? "border-primary bg-primary text-primary-foreground"
                                        : available
                                          ? isUpgradeSlot
                                            ? "border-primary/60 bg-primary/10 text-primary hover:bg-primary/20"
                                            : "border-dashed border-border bg-background hover:border-primary/60"
                                          : "border-border/40 bg-muted/30 text-muted-foreground/40",
                                    ].join(" ")}
                                  >
                                    <span className="flex h-full min-h-12 flex-col items-center justify-center gap-1 px-1 py-1.5">
                                      <span className="line-clamp-2 text-[10px] leading-tight">
                                        {slot
                                          ? BUILDING_LABELS[slot.building] ?? slot.building
                                          : "Pusty"}
                                      </span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => selectable && setRegionId(r.id)}
                          disabled={!selectable}
                          className={[
                            "w-full rounded-lg border p-3 text-left transition-colors",
                            selectedRegion
                              ? "border-primary bg-primary/10"
                              : selectable
                                ? "border-border bg-background/40 hover:border-primary/60"
                                : "border-border/50 bg-muted/20 opacity-55",
                          ].join(" ")}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <p className="font-semibold">{r.name}</p>
                            {!item.building?.startsWith("factory_") ? (
                              <>
                                <span className="text-xs text-muted-foreground">
                                  {r.slots.length}/9 · {units(r.aa_defense)} OPL
                                </span>
                                <span
                                  className={[
                                    "shrink-0 text-[10px] font-semibold uppercase tracking-wider",
                                    upgradeSlot || selectable
                                      ? "text-primary"
                                      : "text-muted-foreground",
                                  ].join(" ")}
                                >
                                  {upgradeSlot
                                    ? `ULEPSZENIE · SLOT ${upgradeSlot.slot_index}`
                                    : selectable
                                      ? "DOSTĘPNY"
                                      : "NIEDOSTĘPNY"}
                                </span>
                              </>
                            ) : null}
                          </div>

                          {!item.building?.startsWith("factory_") ? (
                            <>
                              <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                                {Array.from({ length: 9 }, (_, index) => {
                                  const slotIndex = index + 1;
                                  const slot = r.slots.find((s) => s.slot_index === slotIndex);
                                  const isUpgrade = slot?.building === required;
                                  return (
                                    <div
                                      key={slotIndex}
                                      className={[
                                        "min-h-12 rounded border px-1.5 py-1 text-center",
                                        isUpgrade
                                          ? "border-primary bg-primary/15 text-primary"
                                          : slot
                                            ? "border-border bg-muted/30 text-foreground"
                                            : "border-dashed border-border/60 text-muted-foreground",
                                      ].join(" ")}
                                    >
                                      <p className="text-[9px] uppercase tracking-wider opacity-70">
                                        S{slotIndex}
                                      </p>
                                      <p className="mt-1 line-clamp-2 text-[10px] leading-tight">
                                        {slot
                                          ? BUILDING_LABELS[slot.building] ?? slot.building
                                          : "Pusty"}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>

                              {upgradeSlot ? (
                                <p className="mt-2 text-[11px] font-medium text-primary">
                                  Tutaj możesz kupić {item.name} — zastąpi{" "}
                                  {BUILDING_LABELS[upgradeSlot.building] ?? upgradeSlot.building}{" "}
                                  w slocie {upgradeSlot.slot_index}.
                                </p>
                              ) : regionBlock && regionBlock !== "Brak wolnych slotów" && isBuilding ? (
                                <p className="mt-2 text-[11px] text-destructive">{regionBlock}</p>
                              ) : null}
                            </>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {isBulkPlacement ? (
                    <p className="text-xs text-muted-foreground">
                      Wybrano: {factoryTargets.length} slotów
                    </p>
                  ) : null}
                  {upgradeTarget ? (
                    <p className="text-primary text-xs">
                      Wybrany region: ulepszenie zastąpi{" "}
                      {BUILDING_LABELS[upgradeTarget.building] ?? upgradeTarget.building}{" "}
                      w slocie {upgradeTarget.slot_index} — nie zajmie dodatkowego miejsca.
                    </p>
                  ) : blockReason && blockReason !== "Brak wolnych slotów" ? (
                    <p className="text-destructive text-xs">{blockReason}</p>
                  ) : null}
                </div>
              ) : null}

              <div className="panel hud-frame space-y-2 p-4 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground uppercase">KR</span>
                  <span className={`num ${krShort ? "text-destructive" : "text-foreground"}`}>
                    {fmtKRCompact(haveKr)} / {fmtKRCompact(needKr)}
                  </span>
                </div>
                {resourceRows.map((row) => (
                  <div key={row.r} className="flex justify-between gap-2">
                    <span className="text-muted-foreground uppercase">
                      {RESOURCE_LABELS[row.r]}
                    </span>
                    <span className={`num ${row.missing ? "text-destructive" : "text-foreground"}`}>
                      {groupDigits(row.have)} / {groupDigits(row.need)}
                    </span>
                  </div>
                ))}
                <div className="border-border mt-2 flex justify-between gap-2 border-t pt-3">
                  <span className="text-muted-foreground uppercase">Koszt razem</span>
                  <span className="num text-primary">{kr(needKr)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground uppercase">Skarbiec po zakupie</span>
                  <span className={`num ${krShort ? "text-destructive" : "text-success"}`}>
                    {kr(haveKr - needKr)}
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setItem(null)}>
                  Anuluj
                </Button>
                <Button
                  className="flex-1"
                  disabled={buy.isPending || cannotBuy}
                  onClick={() => buy.mutate({ item, qty, targets: factoryTargets })}
                >
                  {buy.isPending ? "Realizuję…" : isBulkPlacement ? `Kup ${factoryTargets.length} ${isFactory ? "fabryk" : "wytwórni"}` : isFactoryUpgrade ? "Potwierdź ulepszenie" : "Potwierdź zakup"}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
