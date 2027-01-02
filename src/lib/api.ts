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

export const shopQuery = queryOptions({
  queryKey: ["shop_items"],
  queryFn: async () =>
    (await unwrap(
      supabase.from("shop_items").select("code,name,category,description,building,cost_kr,cost_coal,cost_oil,cost_copper,cost_iron,cost_uranium,income_kr,upkeep_coal,produces,produces_amount,sort_order,active").eq("active", true).order("sort_order"),
    )).map((row: Record<string, unknown>) => normalizeShopItem(row)),
});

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

// Zachowaj dotychczasowy publiczny punkt importu dla ekranów korzystających z API rynku.
export * from "./region-api";
export * from "./market-api";
