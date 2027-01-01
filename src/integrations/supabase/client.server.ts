// Cloudflare Worker-only Supabase service client. Never import into browser modules.
import { env } from "cloudflare:workers";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

type WorkerBindings = {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

function runtimeEnv(name: keyof WorkerBindings): string | undefined {
  const value = (env as unknown as WorkerBindings)[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    if (isNewSupabaseApiKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

function createSupabaseAdminClient() {
  const supabaseUrl = runtimeEnv("SUPABASE_URL");
  const serviceRoleKey = runtimeEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    const missing = [
      ...(!supabaseUrl ? ["SUPABASE_URL"] : []),
      ...(!serviceRoleKey ? ["SUPABASE_SERVICE_ROLE_KEY"] : []),
    ];
    throw new Error(`Missing Cloudflare Worker secret/binding(s): ${missing.join(", ")}`);
  }
  if (!supabaseUrl.startsWith("https://okgmokxndszzsugqlypm.supabase.co")) {
    throw new Error("Supabase server binding points to an unexpected project");
  }
  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    global: { fetch: createSupabaseFetch(serviceRoleKey) },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let cached: ReturnType<typeof createSupabaseAdminClient> | undefined;
export const supabaseAdmin = new Proxy({} as ReturnType<typeof createSupabaseAdminClient>, {
  get(_target, property, receiver) {
    cached ??= createSupabaseAdminClient();
    return Reflect.get(cached, property, receiver);
  },
});
