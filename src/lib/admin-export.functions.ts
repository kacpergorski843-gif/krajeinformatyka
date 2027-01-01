import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { big } from "@/lib/format";

const EXPORT_TABLES = [
  "admin_actions",
  "app_maintenance_mode",
  "app_update_log",
  "bilateral_agreement_runs",
  "bilateral_agreements",
  "countries",
  "country_suggestions",
  "economy_bonuses",
  "economy_runs",
  "main_admin_test_sessions",
  "market_audit_events",
  "market_negotiations",
  "market_offers",
  "market_sales",
  "missile_strikes",
  "player_activity",
  "profiles",
  "region_occupations",
  "region_slots",
  "regions",
  "shop_items",
  "transactions",
  "user_roles",
] as const;

type ExportTable = (typeof EXPORT_TABLES)[number];

type CountryExportSummary = {
  id: string;
  country: string;
  balance_kr: string;
  coal: string;
  oil: string;
  copper: string;
  iron: string;
  uranium: string;
  regions_count: number;
  buildings_count: number;
  buildings: Record<string, number>;
};

type ExportSummary = {
  countries_count: number;
  total_balance_kr: string;
  total_resources: Record<string, string>;
  regions_count: number;
  buildings_count: number;
  buildings_by_type: Record<string, number>;
  countries: CountryExportSummary[];
};

type ExportResult = {
  generated_at: string;
  summary: ExportSummary;
  tables: Record<string, any[]>;
  errors: { table: string; message: string }[];
  auth_users: any[];
};

function buildExportSummary(tables: Record<string, any[]>): ExportSummary {
  const countries = tables.countries ?? [];
  const regions = tables.regions ?? [];
  const slots = tables.region_slots ?? [];
  const resourceKeys = ["coal", "oil", "copper", "iron", "uranium"] as const;
  const totalResources: Record<string, bigint> = Object.fromEntries(
    resourceKeys.map((key) => [key, 0n]),
  );
  let totalBalance = 0n;
  const regionCounts = new Map<string, number>();
  const regionCountry = new Map<string, string>();
  const buildingCounts = new Map<string, number>();
  const countryBuildings = new Map<string, Map<string, number>>();

  for (const region of regions) {
    const countryId = String(region.country_id ?? "");
    const regionId = String(region.id ?? "");
    regionCounts.set(countryId, (regionCounts.get(countryId) ?? 0) + 1);
    regionCountry.set(regionId, countryId);
  }

  for (const slot of slots) {
    const building = String(slot.building ?? "unknown");
    const countryId = regionCountry.get(String(slot.region_id ?? "")) ?? "";
    buildingCounts.set(building, (buildingCounts.get(building) ?? 0) + 1);
    if (!countryBuildings.has(countryId)) countryBuildings.set(countryId, new Map());
    const perCountry = countryBuildings.get(countryId)!;
    perCountry.set(building, (perCountry.get(building) ?? 0) + 1);
  }

  const countrySummaries = countries.map((country) => {
    const balance = big(String(country.balance ?? 0));
    totalBalance += balance;
    const resources: Record<string, string> = {};
    for (const key of resourceKeys) {
      const amount = big(String(country[key] ?? 0));
      totalResources[key] += amount;
      resources[key] = amount.toString();
    }
    const buildings: Record<string, number> = Object.fromEntries(
      [...(countryBuildings.get(String(country.id)) ?? new Map<string, number>()).entries()].sort(([a], [b]) =>
        a.localeCompare(b),
      ),
    );
    return {
      id: String(country.id),
      country: String(country.name ?? "Bez nazwy"),
      balance_kr: balance.toString(),
      coal: resources.coal,
      oil: resources.oil,
      copper: resources.copper,
      iron: resources.iron,
      uranium: resources.uranium,
      regions_count: regionCounts.get(String(country.id)) ?? 0,
      buildings_count: Object.values(buildings).reduce<number>((sum, count) => sum + count, 0),
      buildings,
    };
  }).sort((a, b) => a.country.localeCompare(b.country, "pl"));

  return {
    countries_count: countries.length,
    total_balance_kr: totalBalance.toString(),
    total_resources: Object.fromEntries(
      resourceKeys.map((key) => [key, totalResources[key].toString()]),
    ),
    regions_count: regions.length,
    buildings_count: slots.length,
    buildings_by_type: Object.fromEntries(
      [...buildingCounts.entries()].sort(([a], [b]) => a.localeCompare(b)),
    ),
    countries: countrySummaries,
  };
}

async function readAllRows(table: ExportTable): Promise<{ rows: any[]; error?: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const rows: any[] = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db
      .from(table)
      .select("*")
      .range(offset, offset + pageSize - 1);

    if (error) return { rows, error: error.message };
    const page = Array.isArray(data) ? data : [];
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  return { rows };
}

async function readAllAuthUsers() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const users: any[] = [];
  const perPage = 1000;

  for (let page = 1; ; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(error.message);

    const pageUsers = data.users.map((user) => ({
      id: user.id,
      email: user.email ?? null,
      phone: user.phone ?? null,
      created_at: user.created_at,
      updated_at: user.updated_at,
      last_sign_in_at: user.last_sign_in_at ?? null,
      email_confirmed_at: user.email_confirmed_at ?? null,
      banned_until: user.banned_until ?? null,
      role: user.role ?? null,
    }));

    users.push(...pageUsers);
    if (pageUsers.length < perPage) break;
  }

  return users;
}

export const exportApplicationData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ExportResult> => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("is_admin", {
      _user_id: context.userId,
    });

    if (roleError) throw new Error(roleError.message);
    if (isAdmin !== true) throw new Error("Brak uprawnień administratora");

    const { data: isMainAdmin, error: mainAdminError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "MAIN_ADMIN",
    });
    if (mainAdminError) throw new Error(mainAdminError.message);
    if (isMainAdmin !== true) {
      throw new Error("Pełny eksport danych jest dostępny wyłącznie dla głównego administratora");
    }

    const tables: Record<string, any[]> = {};
    const errors: { table: string; message: string }[] = [];

    for (const table of EXPORT_TABLES) {
      const result = await readAllRows(table);
      tables[table] = result.rows;
      if (result.error) errors.push({ table, message: result.error });
    }

    let auth_users: any[] = [];
    try {
      auth_users = await readAllAuthUsers();
    } catch (error) {
      errors.push({
        table: "auth.users",
        message: error instanceof Error ? error.message : "Nie udało się pobrać użytkowników Auth",
      });
    }

    return {
      generated_at: new Date().toISOString(),
      summary: buildExportSummary(tables),
      tables,
      errors,
      auth_users,
    };
  });
