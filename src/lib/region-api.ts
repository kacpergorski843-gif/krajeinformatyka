import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

async function unwrap<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>) {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

/** Region data contracts and queries, including occupation history. */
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
