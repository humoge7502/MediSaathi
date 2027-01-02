/**
 * Configuration for the optional shared web-tier rate limiter (SEC-005 / TD-18).
 *
 * Kept free of Prisma imports so `src/proxy.ts` can read its configuration
 * without pulling the database client into every default-mode request. The
 * SQLite-backed implementation lives in `rate-store.ts` and is loaded lazily
 * only when the operator opts in.
 */
import { createHmac } from "node:crypto";

/** The API tier uses the same minimum; a short shared secret would make the
 *  HMAC bucket names reversible and weaken the "no raw client key on disk"
 *  property. */
export const RATE_KEY_MIN_SECRET = 16;

export interface SharedRateConfig {
  enabled: boolean;
  secret: string | null;
  reason: "enabled" | "store-not-sqlite" | "secret-too-short";
}

/**
 * Read the shared-rate-limit policy from the environment.
 *
 * Default is `memory` (the historical per-process limiter). Setting
 * `MEDISAATHI_RATE_STORE=sqlite` alone is not enough: a shared store without a
 * deployment secret is refused rather than silently falling back to an
 * unshared or reversible key. The caller keeps the in-memory limiter as the
 * fallback, so a misconfiguration degrades to the old posture instead of
 * removing the ceiling.
 */
export function sharedRateConfig(
  env: Record<string, string | undefined> = process.env,
): SharedRateConfig {
  const mode = (env.MEDISAATHI_RATE_STORE ?? "memory").trim().toLowerCase();
  if (mode !== "sqlite") {
    return { enabled: false, secret: null, reason: "store-not-sqlite" };
  }
  const secret = env.MEDISAATHI_RATE_KEY_SECRET ?? "";
  if (secret.length < RATE_KEY_MIN_SECRET) {
    return { enabled: false, secret: null, reason: "secret-too-short" };
  }
  return { enabled: true, secret, reason: "enabled" };
}

/** HMAC-SHA256 bucket name: the database never stores the raw client key. */
export function rateBucket(key: string, secret: string): string {
  return createHmac("sha256", secret).update(key).digest("hex");
}
