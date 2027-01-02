import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

async function unwrap<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>) {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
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

export const shopQuery = queryOptions({
  queryKey: ["shop_items"],
  queryFn: async () =>
    (await unwrap(
      supabase.from("shop_items").select("code,name,category,description,building,cost_kr,cost_coal,cost_oil,cost_copper,cost_iron,cost_uranium,income_kr,upkeep_coal,produces,produces_amount,sort_order,active").eq("active", true).order("sort_order"),
    )).map((row: Record<string, unknown>) => normalizeShopItem(row)),
});

export const adminShopQuery = queryOptions({
  queryKey: ["admin_shop_items"],
  queryFn: async () =>
    (await unwrap(
      supabase.from("shop_items").select("code,name,category,description,building,cost_kr,cost_coal,cost_oil,cost_copper,cost_iron,cost_uranium,income_kr,upkeep_coal,produces,produces_amount,sort_order,active").order("sort_order"),
    )).map((row: Record<string, unknown>) => normalizeShopItem(row)),
});
