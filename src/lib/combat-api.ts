import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

async function unwrap<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>) {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

function normalizeMissileStrike(row: Record<string, unknown>): MissileStrike {
  return {
    ...row,
    aa_defense: String(row.aa_defense ?? "0"),
    region_aa: row.region_aa == null ? null : String(row.region_aa),
    required_aa: row.required_aa == null ? null : String(row.required_aa),
  } as unknown as MissileStrike;
}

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
