async function unwrap<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>) {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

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
