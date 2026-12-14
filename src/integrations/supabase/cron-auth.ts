// Shared-secret authentication for protected scheduled HTTP endpoints.
type RuntimeGlobals = typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
  __env__?: Record<string, unknown>;
};

function runtimeEnv(name: string): string | undefined {
  const globals = globalThis as RuntimeGlobals;
  const value = globals.__env__?.[name] ?? globals.process?.env?.[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export async function authenticateCronRequest(
  request: Request,
): Promise<Response | null> {
  const currentSecret = runtimeEnv("APP_CRON_SECRET");
  const previousSecret = runtimeEnv("APP_CRON_SECRET_PREVIOUS");

  if (!currentSecret) {
    return new Response("Server configuration error", { status: 500 });
  }

  const match = /^Bearer ([^\\s,]+)$/.exec(
    request.headers.get("authorization") ?? "",
  );
  const token = match?.[1];
  if (!token) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (value: string) =>
    createHash("sha256").update(value, "utf8").digest();
  const providedDigest = digest(token);
  const currentMatches = timingSafeEqual(providedDigest, digest(currentSecret));
  const previousMatches = timingSafeEqual(
    providedDigest,
    digest(previousSecret ?? currentSecret),
  );

  if (!currentMatches && !previousMatches) {
    return new Response("Unauthorized", { status: 401 });
  }

  return null;
}
