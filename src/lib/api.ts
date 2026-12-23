import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

function withTimeout<T>(promise: PromiseLike<T>, label: string, timeoutMs = 12_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeoutId = setTimeout(() => reject(new Error(`${label} — przekroczono limit czasu. Spróbuj ponownie.`)), timeoutMs);
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timeoutId); resolve(value); },
      (error) => { clearTimeout(timeoutId); reject(error); },
    );
  });
}

async function unwrap<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>) {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

export type CountryStats = {
  country_id: string;
  name: string;
  flag: string;
  balance: string;
  coal: string;
  oil: string;
  copper: string;
  iron: string;
  uranium: string;
  aa_defense: string;
  missile_1: string;
  missile_2: string;
  missile_3: string;
  soldier_packs: string;
  tank_packs: string;
  war_votes: number;
  fort_votes: number;
  total_votes: number;
  regions_count: number;
  gross_income: string;
  coal_upkeep: string;
  coal_prod: string;
  oil_prod: string;
  copper_prod: string;
  iron_prod: string;
  uranium_prod: string;
  forts: number;
  military_value: string;
  vote_potential: number;
  region_aa_total: string;
};

export type PublicRankingRow = {
  country_id: string;
  name: string;
  gross_income: string;
  military_value: string;
  war_votes: number;
  regions_count: number;
};

const COUNTRY_STATS_STRING_FIELDS = [
  "balance", "coal", "oil", "copper", "iron", "uranium",
  "aa_defense", "missile_1", "missile_2", "missile_3", "soldier_packs", "tank_packs",
  "gross_income", "coal_upkeep", "coal_prod", "oil_prod", "copper_prod", "iron_prod",
  "uranium_prod", "military_value", "region_aa_total",
] as const;

function normalizeCountryStats(row: Record<string, unknown>): CountryStats {
  const normalized = { ...row };
  for (const field of COUNTRY_STATS_STRING_FIELDS) {
    normalized[field] = String(row[field] ?? "0");
  }
  return normalized as unknown as CountryStats;
}

function normalizeMissileStrike(row: Record<string, unknown>): MissileStrike {
  return {
    ...row,
    aa_defense: String(row.aa_defense ?? "0"),
    region_aa: row.region_aa == null ? null : String(row.region_aa),
    required_aa: row.required_aa == null ? null : String(row.required_aa),
  } as unknown as MissileStrike;
}

function normalizeShopItem(row: Record<string, unknown>): ShopItem {
  return {
    ...row,
    cost_kr: String(row.cost_kr ?? "0"),
    cost_coal: String(row.cost_coal ?? "0"),
    cost_oil: String(row.cost_oil ?? "0"),
    cost_copper: String(row.cost_copper ?? "0"),
    cost_iron: String(row.cost_iron ?? "0"),
    cost_uranium: String(row.cost_uranium ?? "0"),
    income_kr: String(row.income_kr ?? "0"),
    upkeep_coal: String(row.upkeep_coal ?? "0"),
    produces_amount: String(row.produces_amount ?? "0"),
  } as unknown as ShopItem;
}

export type ShopItem = {
  code: string;
  name: string;
  category: string;
  description: string;
  building: string | null;
  cost_kr: string;
  cost_coal: string;
  cost_oil: string;
  cost_copper: string;
  cost_iron: string;
  cost_uranium: string;
  income_kr: string;
  upkeep_coal: string;
  produces: string | null;
  produces_amount: string;
  sort_order: number;
  active: boolean;
};

export type MissileStrike = {
  id: string;
  attacker_country_id: string | null;
  defender_country_id: string | null;
  region_id: string | null;
  region_name: string;
  missile_code: string;
  result: string;
  aa_defense: string;
  region_aa: string | null;
  required_aa: string | null;
  destroyed: { slot_index: number; building: string }[];
  created_at: string;
};


export type Me = {
  userId: string;
  email: string | null;
  displayName: string | null;
  countryId: string | null;
  role: "PLAYER" | "ADMIN" | "MAIN_ADMIN";
  isAdmin: boolean;
  isMainAdmin: boolean;
  mainAdminExists: boolean;
};

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async (): Promise<Me | null> => {
    // The authenticated route validates the user with getUser(). Reading the
    // already-restored session here avoids a second Auth network round-trip.
    const { data: sessionData, error: sessionError } = await withTimeout(supabase.auth.getSession(), "Wczytywanie sesji", 10_000);
    if (sessionError) throw new Error(sessionError.message);
    const user = sessionData.session?.user;
    if (!user) return null;

    // These independent reads used to run sequentially, delaying the first
    // render by two extra network round-trips.
    const [profileResult, rolesResult, mainAdminResult] = await withTimeout(Promise.all([
      supabase
        .from("profiles")
        .select("display_name, country_id")
        .eq("id", user.id)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", user.id),
      supabase.rpc("main_admin_exists"),
    ]), "Wczytywanie danych konta", 12_000);
    if (profileResult.error) throw new Error(profileResult.error.message);
    if (rolesResult.error) throw new Error(rolesResult.error.message);
    if (mainAdminResult.error) throw new Error(mainAdminResult.error.message);

    const profile = profileResult.data;
    const roles = rolesResult.data;
    const mainAdminExists = mainAdminResult.data;
    const list = (roles ?? []).map((r) => r.role as Me["role"]);
    const role: Me["role"] = list.includes("MAIN_ADMIN")
      ? "MAIN_ADMIN"
      : list.includes("ADMIN")
        ? "ADMIN"
        : "PLAYER";
    return {
      userId: user.id,
      email: user.email ?? null,
      displayName: profile?.display_name ?? null,
      countryId: profile?.country_id ?? null,
      role,
      isAdmin: role !== "PLAYER",
      isMainAdmin: role === "MAIN_ADMIN",
      mainAdminExists: mainAdminExists === true,
    };
  },
  retry: 1,
  retryDelay: 1_000,
});

export const countriesQuery = queryOptions({
  queryKey: ["country_stats"],
  queryFn: async () => {
    try {
      return await readCountryStats("world_country_stats");
    } catch (error) {
      if (!isMissingRelationError(error)) throw error;
      return readCountryStats("country_stats");
    }
  },
});

export type AgreementAmounts = {
  balance: string;
  coal: string;
  oil: string;
  copper: string;
  iron: string;
  uranium: string;
};

export type BilateralAgreement = {
  id: string;
  country_a_id: string;
  country_b_id: string;
  a_amounts: AgreementAmounts;
  b_amounts: AgreementAmounts;
  interval_days: number;
  next_run_date: string;
  ends_at: string;
  status: "ACTIVE" | "CANCELLED" | "EXPIRED";
  created_at: string;
};

export const agreementsQuery = queryOptions({
  queryKey: ["bilateral_agreements"],
  queryFn: async (): Promise<BilateralAgreement[]> => {
    const rows = await unwrap(
      supabase
        .from("bilateral_agreements")
        .select("id,country_a_id,country_b_id,a_balance,a_coal,a_oil,a_copper,a_iron,a_uranium,b_balance,b_coal,b_oil,b_copper,b_iron,b_uranium,interval_days,next_run_date,ends_at,status,created_at")
        .order("created_at", { ascending: false })
        .limit(200),
    ) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      id: row.id as string,
      country_a_id: row.country_a_id as string,
      country_b_id: row.country_b_id as string,
      a_amounts: {
        balance: String(row.a_balance ?? 0), coal: String(row.a_coal ?? 0), oil: String(row.a_oil ?? 0),
        copper: String(row.a_copper ?? 0), iron: String(row.a_iron ?? 0), uranium: String(row.a_uranium ?? 0),
      },
      b_amounts: {
        balance: String(row.b_balance ?? 0), coal: String(row.b_coal ?? 0), oil: String(row.b_oil ?? 0),
        copper: String(row.b_copper ?? 0), iron: String(row.b_iron ?? 0), uranium: String(row.b_uranium ?? 0),
      },
      interval_days: row.interval_days as number,
      next_run_date: row.next_run_date as string,
      ends_at: row.ends_at as string,
      status: row.status as BilateralAgreement["status"],
      created_at: row.created_at as string,
    }));
  },
  staleTime: 60_000,
});

export const shopQuery = queryOptions({
  queryKey: ["shop_items"],
  queryFn: async () =>
    (await unwrap(
      supabase.from("shop_items").select("code,name,category,description,building,cost_kr,cost_coal,cost_oil,cost_copper,cost_iron,cost_uranium,income_kr,upkeep_coal,produces,produces_amount,sort_order,active").eq("active", true).order("sort_order"),
    )).map((row: Record<string, unknown>) => normalizeShopItem(row)),
});

export type RegionWithSlots = {
  id: string;
  name: string;
  country_id: string;
  aa_defense: string;
  slots: { id: string; slot_index: number; building: string }[];
};

type RegionRow = {
  id: string;
  name: string;
  country_id: string;
  aa_defense: string;
  region_slots: RegionWithSlots["slots"] | null;
};


export function regionAaQuery(countryId: string | null | undefined) {
  return queryOptions({
    queryKey: ["region_aa", countryId],
    enabled: !!countryId,
    queryFn: async (): Promise<Array<{ id: string; name: string; aa_defense: string }>> => {
      const rows = await unwrap(
        supabase
          .from("regions")
          .select("id,name,aa_defense")
          .eq("country_id", countryId!)
          .order("created_at"),
      );
      return (rows ?? []).map((region) => ({
        id: region.id,
        name: region.name,
        aa_defense: String(region.aa_defense ?? 0),
      }));
    },
  });
}

export function regionsQuery(countryId: string | null | undefined) {
  return queryOptions({
    queryKey: ["regions", countryId],
    enabled: !!countryId,
    queryFn: async (): Promise<RegionWithSlots[]> => {
      const rows = await unwrap(
        supabase
          .from("regions")
          .select("id, name, country_id, aa_defense, region_slots(id, slot_index, building)")
          .eq("country_id", countryId!)
          .order("created_at"),
      );
      return ((rows ?? []) as unknown as RegionRow[]).map((r) => ({
        id: r.id,
        name: r.name,
        country_id: r.country_id,
        aa_defense: String(r.aa_defense ?? 0),
        slots: [...(r.region_slots ?? [])].sort((a, b) => a.slot_index - b.slot_index),
      }));

    },
  });
}

export function transferRegionsQuery(countryId: string | null | undefined) {
  return queryOptions({
    queryKey: ["transfer_regions", countryId],
    enabled: !!countryId,
    queryFn: async (): Promise<Array<{ id: string; name: string; country_id: string; aa_defense: string }>> => {
      const rows = await unwrap(
        supabase.from("regions").select("id,name,country_id,aa_defense").eq("country_id", countryId!).order("created_at"),
      );
      return (rows ?? []).map((region) => ({ ...region, aa_defense: String(region.aa_defense ?? 0) }));
    },
  });
}

export type RegionOccupation = {
  id: string;
  region_id: string;
  previous_country_id: string;
  current_country_id: string;
  occupied_at: string;
  event_type: "OCCUPATION" | "REVERT";
  region_name: string;
  controller_country_id: string;
  owner_country_id: string;
  is_active: boolean;
};

export function regionOccupationsQuery(countryId: string | null | undefined) {
  return queryOptions({
    queryKey: ["region_occupations", countryId],
    enabled: !!countryId,
    queryFn: async (): Promise<RegionOccupation[]> => {
      const rows = (await unwrap(
        supabase
          .from("region_occupations")
          .select(
            "id, region_id, previous_country_id, current_country_id, occupied_at, event_type, regions(name,country_id,owner_country_id)",
          )
          .or(`previous_country_id.eq.${countryId},current_country_id.eq.${countryId}`)
          .order("occupied_at", { ascending: false })
          .limit(100),
      )) as unknown as Array<
        RegionOccupation & {
          regions?: { name?: string; country_id?: string; owner_country_id?: string } | null;
        }
      >;

      if (!rows.length) return [];

      // A country can appear in several historical takeovers of the same region.
      // Determine the latest event across all countries before marking any row active.
      const latestEvents = (await unwrap(
        (supabase as any)
          .from("region_occupations")
          .select("id, region_id, event_type")
          .in("region_id", [...new Set(rows.map((row) => row.region_id))])
          .order("occupied_at", { ascending: false })
          .order("id", { ascending: false }),
      )) as Array<{
        id: string;
        region_id: string;
        event_type: "OCCUPATION" | "REVERT";
      }>;

      const latestByRegion = new Map<string, (typeof latestEvents)[number]>();
      for (const event of latestEvents) {
        if (!latestByRegion.has(event.region_id)) latestByRegion.set(event.region_id, event);
      }

      return rows.map((row) => {
        const controllerCountryId = row.regions?.country_id ?? "";
        const ownerCountryId = row.regions?.owner_country_id ?? row.previous_country_id;
        const latestEvent = latestByRegion.get(row.region_id);
        return {
          id: row.id,
          region_id: row.region_id,
          previous_country_id: row.previous_country_id,
          current_country_id: row.current_country_id,
          occupied_at: row.occupied_at,
          event_type: row.event_type,
          region_name: row.regions?.name ?? "Nieznany region",
          controller_country_id: controllerCountryId,
          owner_country_id: ownerCountryId,
          is_active:
            latestEvent?.id === row.id &&
            latestEvent.event_type === "OCCUPATION" &&
            controllerCountryId === row.current_country_id &&
            ownerCountryId !== controllerCountryId,
        };
      });
    },
  });
}

export type OccupiedRegion = RegionWithSlots & {
  occupied_at: string;
  occupier_country_id: string;
  occupier_country_name: string;
};

export type AdminActiveRegionOccupation = {
  region_id: string;
  region_name: string;
  occupier_country_id: string;
  occupier_country_name: string;
  previous_country_id: string;
  previous_country_name: string;
  occupied_at: string;
};

export function adminActiveRegionOccupationsQuery() {
  return queryOptions({
    queryKey: ["admin_active_region_occupations"],
    queryFn: async (): Promise<AdminActiveRegionOccupation[]> => {
      // Read only columns present in the original production schema.
      // Older deployments may not have owner_country_id or event_type.
      const regions = await unwrap(
        supabase
          .from("regions")
          .select("id,name,country_id")
          .order("name", { ascending: true }),
      ) as Array<{ id: string; name: string; country_id: string }>;

      if (!regions.length) return [];

      const events = await unwrap(
        supabase
          .from("region_occupations")
          .select("id,region_id,previous_country_id,current_country_id,occupied_at")
          .in("region_id", regions.map((region) => region.id))
          .order("occupied_at", { ascending: false })
          .order("id", { ascending: false }),
      ) as Array<{
        id: string;
        region_id: string;
        previous_country_id: string;
        current_country_id: string;
        occupied_at: string;
      }>;

      if (!events.length) return [];

      // In legacy schemas a revert is recorded as a reverse country transition.
      // Match those rows to the corresponding admin audit entry instead of
      // relying on the event_type column introduced by a later migration.
      const revertActions = await unwrap(
        supabase
          .from("admin_actions")
          .select("details")
          .eq("action", "REVERT_REGION_OCCUPATION"),
      ) as Array<{ details: Record<string, unknown> | null }>;

      const isRevertEvent = (event: (typeof events)[number]) =>
        revertActions.some(({ details }) => {
          if (!details || details.region_id !== event.region_id) return false;
          const previousOccupier =
            details.previous_occupier_country_id ?? details.previous_controller_country_id;
          const restoredCountry =
            details.restored_owner_country_id ?? details.restored_country_id;
          if (
            previousOccupier !== event.previous_country_id ||
            restoredCountry !== event.current_country_id
          ) return false;
          const revertedAt = details.reverted_at;
          if (typeof revertedAt !== "string") return true;
          const delta = Math.abs(
            new Date(event.occupied_at).getTime() - new Date(revertedAt).getTime(),
          );
          return Number.isFinite(delta) && delta <= 5000;
        });

      const latestByRegion = new Map<string, (typeof events)[number]>();
      for (const event of events) {
        if (!latestByRegion.has(event.region_id)) latestByRegion.set(event.region_id, event);
      }

      const active = regions.flatMap((region) => {
        const latest = latestByRegion.get(region.id);
        if (
          !latest ||
          isRevertEvent(latest) ||
          latest.current_country_id !== region.country_id ||
          latest.previous_country_id === latest.current_country_id
        ) return [];
        return [{ region, event: latest }];
      });
      if (!active.length) return [];

      const countryIds = [...new Set(active.flatMap(({ region, event }) => [
        region.country_id,
        event.previous_country_id,
      ]))];
      const countries = await unwrap(
        supabase.from("countries").select("id,name").in("id", countryIds),
      ) as Array<{ id: string; name: string }>;
      const countryNames = new Map(countries.map((country) => [country.id, country.name]));

      return active.map(({ region, event }) => ({
        region_id: region.id,
        region_name: region.name,
        occupier_country_id: region.country_id,
        occupier_country_name: countryNames.get(region.country_id) ?? "Nieznane państwo",
        previous_country_id: event.previous_country_id,
        previous_country_name: countryNames.get(event.previous_country_id) ?? "Nieznane państwo",
        occupied_at: event.occupied_at,
      }));
    },
  });
}
export function occupiedRegionsQuery(countryId: string | null | undefined) {
  return queryOptions({
    queryKey: ["occupied_regions", countryId],
    enabled: !!countryId,
    queryFn: async (): Promise<OccupiedRegion[]> => {
      const stateRows = await unwrap(
        (supabase as any)
          .from("region_control_state")
          .select("region_id,controller_country_id,is_occupied")
          .eq("owner_country_id", countryId!)
          .eq("is_occupied", true),
      ) as Array<{
        region_id: string;
        controller_country_id: string;
        is_occupied: boolean;
      }>;

      if (!stateRows.length) return [];

      const events = await unwrap(
        (supabase as any)
          .from("region_occupations")
          .select("id,region_id,current_country_id,occupied_at,event_type")
          .in("region_id", stateRows.map((row) => row.region_id))
          .order("occupied_at", { ascending: false })
          .order("id", { ascending: false }),
      ) as Array<{
        id: string;
        region_id: string;
        current_country_id: string;
        occupied_at: string;
        event_type: "OCCUPATION" | "REVERT";
      }>;

      const latestByRegion = new Map<string, (typeof events)[number]>();
      for (const event of events) {
        if (!latestByRegion.has(event.region_id)) latestByRegion.set(event.region_id, event);
      }

      const active = stateRows.flatMap((state) => {
        const latest = latestByRegion.get(state.region_id);
        if (
          !latest ||
          latest.event_type !== "OCCUPATION" ||
          latest.current_country_id !== state.controller_country_id
        ) return [];
        return [{ ...latest, region_id: state.region_id }];
      });

      if (!active.length) return [];

      const rows = await unwrap(
        supabase
          .from("regions")
          .select("id, name, country_id, aa_defense, region_slots(id, slot_index, building)")
          .in("id", active.map((occupation) => occupation.region_id)),
      ) as unknown as RegionRow[];

      const countryIds = [...new Set(active.map((occupation) => occupation.current_country_id))];
      const countryRows = await unwrap(
        supabase.from("countries").select("id,name").in("id", countryIds),
      ) as Array<{ id: string; name: string }>;
      const names = new Map(countryRows.map((row) => [row.id, row.name]));
      const occupationByRegion = new Map(active.map((occupation) => [occupation.region_id, occupation]));

      return rows.map((row) => {
        const occupation = occupationByRegion.get(row.id);
        if (!occupation) return null;
        return {
          id: row.id,
          name: row.name,
          country_id: row.country_id,
          aa_defense: String(row.aa_defense ?? 0),
          slots: [...(row.region_slots ?? [])].sort((a, b) => a.slot_index - b.slot_index),
          occupied_at: occupation.occupied_at,
          occupier_country_id: occupation.current_country_id,
          occupier_country_name: names.get(occupation.current_country_id) ?? "Nieznane państwo",
        };
      }).filter((row): row is OccupiedRegion => row !== null)
        .sort((a, b) => new Date(b.occupied_at).getTime() - new Date(a.occupied_at).getTime());
    },
  });
}
export function transactionsQuery(countryId: string | null | undefined, limit = 50) {
  return queryOptions({
    queryKey: ["transactions", countryId, limit],
    queryFn: async () =>
      await unwrap(
        countryId
          ? supabase
              .from("transactions")
              .select("id,country_id,kind,label,amount_kr,created_at,details")
              .eq("country_id", countryId)
              .order("created_at", { ascending: false })
              .limit(limit)
          : supabase
              .from("transactions")
              .select("id,country_id,kind,label,amount_kr,created_at,details")
              .order("created_at", { ascending: false })
              .limit(limit),
      ),
  });
}

export const adminUsersQuery = queryOptions({
  queryKey: ["admin_users"],
  queryFn: async () => {
    const result = await unwrap(supabase.rpc("admin_list_users"));
    if (Array.isArray(result)) return result;
    if (result && typeof result === "object") {
      const wrapped = result as { data?: unknown; users?: unknown; rows?: unknown };
      if (Array.isArray(wrapped.data)) return wrapped.data;
      if (Array.isArray(wrapped.users)) return wrapped.users;
      if (Array.isArray(wrapped.rows)) return wrapped.rows;
    }
    return [];
  },
});

export type ActiveIncomeBonus = {
  id: string;
  percent: number;
  starts_at: string;
  ends_at: string;
  country_id: string | null;
  country_name: string | null;
  created_at: string;
};

export const activeIncomeBonusesQuery = queryOptions({
  queryKey: ["active_income_bonuses"],
  queryFn: async (): Promise<ActiveIncomeBonus[]> => {
    const now = new Date().toISOString();
    const rows = await unwrap(
      supabase
        .from("economy_bonuses")
        .select("id,percent,starts_at,ends_at,country_id,created_at")
        .lte("starts_at", now)
        .gt("ends_at", now)
        .order("ends_at", { ascending: true }),
    ) as Array<{
      id: string;
      percent: number;
      starts_at: string;
      ends_at: string;
      country_id: string | null;
      created_at: string;
    }>;

    const countryIds = [...new Set(rows.map((row) => row.country_id).filter((id): id is string => !!id))];
    const countryNames = new Map<string, string>();

    if (countryIds.length) {
      const countries = await unwrap(
        supabase.from("countries").select("id,name").in("id", countryIds),
      ) as Array<{ id: string; name: string }>;
      for (const country of countries) countryNames.set(country.id, country.name);
    }

    return rows.map((row) => ({
      ...row,
      country_name: row.country_id ? countryNames.get(row.country_id) ?? null : null,
    }));
  },
});

export const adminActionsQuery = queryOptions({
  queryKey: ["admin_actions"],
  queryFn: async () =>
    await unwrap(
      supabase.from("admin_actions").select("id,action,created_at,country_id,details").order("created_at", { ascending: false }).limit(200),
    ),
});

export const economyRunsQuery = queryOptions({
  queryKey: ["economy_runs"],
  queryFn: async () =>
    await unwrap(
      supabase.from("economy_runs").select("id,run_date,ran_at,summary").order("run_date", { ascending: false }).limit(14),
    ),
});

export async function rpc<T = unknown>(
  fn: string,
  args: Record<string, unknown>,
): Promise<T> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const adminShopQuery = queryOptions({
  queryKey: ["admin_shop_items"],
  queryFn: async () =>
    (await unwrap(
      supabase.from("shop_items").select("code,name,category,description,building,cost_kr,cost_coal,cost_oil,cost_copper,cost_iron,cost_uranium,income_kr,upkeep_coal,produces,produces_amount,sort_order,active").order("sort_order"),
    )).map((row: Record<string, unknown>) => normalizeShopItem(row)),
});

export const allRegionOptionsQuery = queryOptions({
  queryKey: ["all_region_options"],
  queryFn: async (): Promise<Array<{ id: string; name: string; country_id: string }>> => {
    const rows = await unwrap(
      supabase.from("regions").select("id,name,country_id").order("created_at"),
    );
    return (rows ?? []) as Array<{ id: string; name: string; country_id: string }>;
  },
});

export const allRegionsQuery = queryOptions({
  queryKey: ["all_regions"],
  queryFn: async (): Promise<RegionWithSlots[]> => {
    const rows = await unwrap(
      supabase
        .from("regions")
        .select("id, name, country_id, aa_defense, region_slots(id, slot_index, building)")
        .order("created_at"),
    );
    return ((rows ?? []) as unknown as RegionRow[]).map((r) => ({
      id: r.id,
      name: r.name,
      country_id: r.country_id,
      aa_defense: String(r.aa_defense ?? 0),
      slots: [...(r.region_slots ?? [])].sort((a, b) => a.slot_index - b.slot_index),
    }));
  },
});

export const adminStrikesQuery = queryOptions({
  queryKey: ["missile_strikes", "admin"],
  queryFn: async () =>
    (await unwrap(
      supabase
        .from("missile_strikes")
        .select("id,attacker_country_id,defender_country_id,region_id,region_name,missile_code,result,aa_defense,region_aa,required_aa,destroyed,created_at")
        .order("created_at", { ascending: false })
        .limit(100),
    )).map((row: Record<string, unknown>) => normalizeMissileStrike(row)),
});

export function strikesQuery(countryId: string | null | undefined) {
  return queryOptions({
    queryKey: ["missile_strikes", countryId],
    enabled: !!countryId,
    queryFn: async () =>
      (await unwrap(
        supabase
          .from("missile_strikes")
          .select("id,attacker_country_id,defender_country_id,region_id,region_name,missile_code,result,aa_defense,region_aa,required_aa,destroyed,created_at")
          .or(`attacker_country_id.eq.${countryId},defender_country_id.eq.${countryId}`)
          .order("created_at", { ascending: false })
          .limit(50),
      )).map((row: Record<string, unknown>) => normalizeMissileStrike(row)),
  });
}

export const publicRankingQuery = queryOptions({
  queryKey: ["public_ranking"],
  queryFn: async () =>
    (await unwrap(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase.from as any)("public_ranking").select("*"),
    ) as Record<string, unknown>[]).map((row: Record<string, unknown>) => ({ ...row, gross_income: String(row.gross_income ?? "0"), military_value: String(row.military_value ?? "0") })) as unknown as PublicRankingRow[],
});

const COUNTRY_STATS_SELECT =
  "country_id,name,flag,balance,coal,oil,copper,iron,uranium,aa_defense,missile_1,missile_2,missile_3,soldier_packs,tank_packs,war_votes,fort_votes,total_votes,regions_count,gross_income,coal_upkeep,coal_prod,oil_prod,copper_prod,iron_prod,uranium_prod,forts,military_value,vote_potential,region_aa_total";

async function readCountryStats(view: "world_country_stats" | "country_stats") {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).from(view).select(COUNTRY_STATS_SELECT).order("name");
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map((row) => normalizeCountryStats(row));
}

async function readCountryStatsById(view: "world_country_stats" | "country_stats", countryId: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from(view)
    .select(COUNTRY_STATS_SELECT)
    .eq("country_id", countryId)
    .maybeSingle();
  if (error) throw error;
  return data ? normalizeCountryStats(data as Record<string, unknown>) : null;
}

async function readPublicCountryFallback(countryId?: string) {
  const query = supabase
    .from("countries")
    .select("id,name,flag,balance,coal,oil,copper,iron,uranium,aa_defense,missile_1,missile_2,missile_3,soldier_packs,tank_packs");
  const { data, error } = countryId
    ? await query.eq("id", countryId).maybeSingle()
    : await query.order("name");
  if (error) throw error;

  const rows = Array.isArray(data) ? data : data ? [data] : [];
  const ids = rows.map((row) => row.id);
  const regionCounts = new Map<string, number>();

  if (ids.length) {
    const { data: regions, error: regionsError } = await supabase.from("regions").select("country_id").in("country_id", ids);
    if (regionsError) throw regionsError;
    for (const region of regions ?? []) {
      regionCounts.set(region.country_id, (regionCounts.get(region.country_id) ?? 0) + 1);
    }
  }

  return (rows.map((row) => ({
    country_id: row.id,
    name: row.name,
    flag: row.flag,
    balance: String(row.balance ?? 0),
    coal: String(row.coal ?? 0),
    oil: String(row.oil ?? 0),
    copper: String(row.copper ?? 0),
    iron: String(row.iron ?? 0),
    uranium: String(row.uranium ?? 0),
    aa_defense: String(row.aa_defense ?? 0),
    missile_1: String(row.missile_1 ?? 0),
    missile_2: String(row.missile_2 ?? 0),
    missile_3: String(row.missile_3 ?? 0),
    soldier_packs: String(row.soldier_packs ?? 0),
    tank_packs: String(row.tank_packs ?? 0),
    war_votes: 0,
    fort_votes: 0,
    total_votes: 0,
    regions_count: regionCounts.get(row.id) ?? 0,
    gross_income: "0",
    coal_upkeep: "0",
    coal_prod: "0",
    oil_prod: "0",
    copper_prod: "0",
    iron_prod: "0",
    uranium_prod: "0",
    forts: 0,
    military_value: "0",
    vote_potential: 0,
    region_aa_total: "0",
  }))) as unknown as CountryStats[];
}

function isMissingRelationError(error: unknown): boolean {
  const value = error as { code?: string; message?: string } | null;
  return value?.code === "42P01" ||
    value?.code === "PGRST205" ||
    /relation .* does not exist|could not find the table|could not find the relation/i.test(value?.message ?? "");
}

export const publicCountriesQuery = queryOptions({
  queryKey: ["public_countries"],
  queryFn: async () => {
    try {
      return await readCountryStats("world_country_stats");
    } catch (error) {
      if (!isMissingRelationError(error)) throw error;
      try {
        return await readCountryStats("country_stats");
      } catch (fallbackError) {
        if (!isMissingRelationError(fallbackError)) throw fallbackError;
        return await readPublicCountryFallback();
      }
    }
  },
});

export function publicCountryQuery(countryId: string | null | undefined) {
  return queryOptions({
    queryKey: ["public_country", countryId],
    enabled: !!countryId,
    queryFn: async () => {
      try {
        return await readCountryStatsById("world_country_stats", countryId!);
      } catch (error) {
        if (!isMissingRelationError(error)) throw error;
        try {
          return await readCountryStatsById("country_stats", countryId!);
        } catch (fallbackError) {
          if (!isMissingRelationError(fallbackError)) throw fallbackError;
          const rows = await readPublicCountryFallback(countryId!);
          return rows[0] ?? null;
        }
      }
    },
  });
}

export function economyBonusQuery(countryId: string | null | undefined) {
  return queryOptions({
    queryKey: ["economy_bonus", countryId],
    enabled: !!countryId,
    queryFn: async () => {
      const now = new Date().toISOString();
      const { data, error } = await supabase
        .from("economy_bonuses")
        .select("id,percent,country_id,starts_at,ends_at")
        .lte("starts_at", now)
        .gt("ends_at", now)
        .or(`country_id.eq.${countryId},country_id.is.null`)
        .order("ends_at", { ascending: true });
      if (error) throw new Error(error.message);

      const rows = (data ?? []) as Array<{
        id: string;
        percent: number;
        country_id: string | null;
        starts_at: string;
        ends_at: string;
      }>;

      return rows.sort((a, b) => {
        const aSpecific = a.country_id === countryId ? 0 : 1;
        const bSpecific = b.country_id === countryId ? 0 : 1;
        if (aSpecific !== bSpecific) return aSpecific - bSpecific;
        return a.ends_at.localeCompare(b.ends_at);
      })[0] ?? null;
    },
  });
}


export type MarketResource = "coal" | "oil" | "copper" | "iron" | "uranium" | "soldier_packs" | "tank_packs" | "missile_1" | "missile_2" | "missile_3";
export type MarketOffer = {
  id: string; seller_country_id: string; resource: MarketResource;
  quantity_total: string; quantity_remaining: string; unit_price: string; total_price_remaining: string;
  created_at: string; expires_at: string; status: "ACTIVE" | "SOLD" | "CANCELLED" | "EXPIRED";
  seller?: { name: string; flag: string | null };
};
export type MarketNegotiation = {
  id: string; offer_id: string; buyer_country_id: string; quantity: string;
  unit_price: string; total_price: string; last_offer_by: "BUYER" | "SELLER";
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED" | "EXPIRED";
  expires_at: string; created_at: string; updated_at: string;
};
export type MarketSale = {
  id: string; offer_id: string; seller_country_id: string; buyer_country_id: string;
  resource: MarketResource; quantity: string; unit_price: string; total_price: string; created_at: string;
};
export const marketOffersQuery = queryOptions({
  queryKey: ["market", "offers"],
  queryFn: async (): Promise<MarketOffer[]> => {
    const rows = await unwrap((supabase as any).from("market_offers").select("id,seller_country_id,resource,quantity_total,quantity_remaining,unit_price,total_price_remaining,created_at,expires_at,status").eq("status","ACTIVE").gt("expires_at",new Date().toISOString()).order("unit_price").order("created_at"));
    const offers = (rows ?? []) as unknown as MarketOffer[];
    if (!offers.length) return [];
    const ids = [...new Set(offers.map(o => o.seller_country_id))];
    const countries = await unwrap((supabase as any).from("countries").select("id,name,flag").in("id",ids));
    const byId = new Map(((countries ?? []) as any[]).map((c: any) => [c.id,{name:c.name,flag:c.flag}]));
    return offers.map(o => ({...o,seller:byId.get(o.seller_country_id) as MarketOffer["seller"]}));
  },
});
export const marketMyOffersQuery = (countryId: string | null | undefined) => queryOptions({
  queryKey: ["market","my-offers",countryId], enabled: !!countryId,
  queryFn: async (): Promise<MarketOffer[]> => (await unwrap((supabase as any).from("market_offers").select("*").eq("seller_country_id",countryId!).order("created_at",{ascending:false}))) as unknown as MarketOffer[],
});
export const marketNegotiationsQuery = queryOptions({
  queryKey: ["market","negotiations"],
  queryFn: async (): Promise<MarketNegotiation[]> => (await unwrap((supabase as any).from("market_negotiations").select("*").eq("status","PENDING").gt("expires_at",new Date().toISOString()).order("updated_at",{ascending:false}))) as unknown as MarketNegotiation[],
});
export const marketSalesQuery = queryOptions({
  queryKey: ["market","sales"],
  queryFn: async (): Promise<MarketSale[]> => (await unwrap((supabase as any).from("market_sales").select("*").order("created_at",{ascending:false}).limit(100))) as unknown as MarketSale[],
});
export async function marketRpc<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return await unwrap((supabase.rpc as any)(name,args)) as T;
}

export type MarketAuditEvent = {
  id: number;
  offer_id: string | null;
  negotiation_id: string | null;
  event_type: string;
  actor_country_id: string | null;
  counterparty_country_id: string | null;
  resource: MarketResource | null;
  quantity: string | null;
  total_price: string | null;
  details: Record<string, unknown>;
  created_at: string;
};
export const marketAuditEventsQuery = queryOptions({
  queryKey: ["market", "audit-events"],
  queryFn: async (): Promise<MarketAuditEvent[]> =>
    (await unwrap((supabase as any).from("market_audit_events")
      .select("id,offer_id,negotiation_id,event_type,actor_country_id,counterparty_country_id,resource,quantity,total_price,details,created_at")
      .order("created_at", { ascending: false }).limit(200))) as unknown as MarketAuditEvent[],
});

export type MarketPricePoint = { resource: MarketResource; created_at: string; unit_price: string; quantity: string; total_price: string };
export const marketPriceHistoryQuery = queryOptions({
  queryKey: ["market","price-history"],
  queryFn: async (): Promise<MarketPricePoint[]> => (await unwrap((supabase as any).from("market_price_history").select("resource,created_at,unit_price,quantity,total_price").order("created_at",{ascending:false}).limit(500))) as unknown as MarketPricePoint[],
});
