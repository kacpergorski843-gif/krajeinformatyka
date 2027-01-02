import { Radar, Rocket, Shield, Truck, Users } from "lucide-react";
import { big } from "@/lib/format";

export type AdminUser = {
  id: string;
  email: string | null;
  display_name: string | null;
  country_id: string | null;
  country_name: string | null;
  role: "PLAYER" | "ADMIN" | "MAIN_ADMIN" | null;
};

export type TransactionRow = {
  id: string;
  country_id: string | null;
  kind: string;
  label: string;
  amount_kr: string;
  created_at: string;
  details?: Record<string, unknown>;
};

export type AdminActionRow = {
  id: string;
  action: string;
  created_at: string;
  country_id: string | null;
  details: Record<string, unknown>;
};

export type EconomyRun = {
  id: string;
  run_date: string;
  ran_at: string;
  summary: Record<string, unknown>;
};

export type FieldKey =
  | "balance"
  | "coal"
  | "oil"
  | "copper"
  | "iron"
  | "uranium"
  | "aa_defense"
  | "missile_1"
  | "missile_2"
  | "missile_3"
  | "soldier_packs"
  | "tank_packs";

export const FIELD_LABELS: Record<FieldKey, string> = {
  balance: "Skarbiec",
  coal: "Węgiel",
  oil: "Ropa",
  copper: "Miedź",
  iron: "Żelazo",
  uranium: "Uran",
  aa_defense: "Obrona OPL",
  missile_1: "Rakiety I",
  missile_2: "Rakiety II",
  missile_3: "Rakiety III",
  soldier_packs: "Żołnierze",
  tank_packs: "Czołgi",
};

export const RESOURCE_FIELDS: FieldKey[] = ["coal", "oil", "copper", "iron", "uranium"];
export const MILITARY_FIELDS: FieldKey[] = ["soldier_packs", "tank_packs", "missile_1", "missile_2", "missile_3"];

export const MILITARY_ICONS: Record<string, typeof Shield> = {
  soldier_packs: Users,
  tank_packs: Truck,
  aa_defense: Radar,
  missile_1: Rocket,
  missile_2: Rocket,
  missile_3: Rocket,
};

export function parseWholeNumber(value: unknown): bigint | null {
  const raw = String(value ?? "").trim();
  if (!/^\d+$/.test(raw)) return null;
  try {
    return big(raw);
  } catch {
    return null;
  }
}

export function compareWholeNumbers(a: string, b: string): number {
  const left = parseWholeNumber(a) ?? 0n;
  const right = parseWholeNumber(b) ?? 0n;
  return left === right ? 0 : left > right ? 1 : -1;
}


export type ApplicationExport = {
  generated_at: string;
  summary: {
    countries_count: number;
    total_balance_kr: string;
    total_resources: Record<string, string>;
    regions_count: number;
    buildings_count: number;
    buildings_by_type: Record<string, number>;
    countries: {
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
    }[];
  };
  tables: Record<string, unknown[]>;
  errors: { table: string; message: string }[];
  auth_users: unknown[];
};
