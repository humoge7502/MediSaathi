/**
 * Shared web-tier rate limiter (SEC-005 / TD-18), opt-in SQLite storage.
 *
 * The web app has always kept its sliding window in process memory. That is
 * correct for a single process, but N worker processes each hand a client N
 * budgets, and the standalone server can be run with more than one process.
 * This module adds the same opt-in store pattern as the API tier
 * (`apps/api/app/rate_store.py`):
 *
 *   MEDISAATHI_RATE_STORE=sqlite
 *   MEDISAATHI_RATE_KEY_SECRET=<at least 16 characters>
 *
 * Keys are HMAC-SHA256(bucket-key, secret) before they reach the DB, so a
 * database read cannot recover a client address. `hitAt` is a plain number
 * (epoch ms) because the limiter's clock is the caller's `Date.now()`.
 *
 * Admission is ONE SQLite statement: an `INSERT … SELECT … WHERE` whose WHERE
 * clause counts only hits inside the window. SQLite executes the statement
 * under its single-writer lock, so two concurrent callers — in the same
 * process or different workers sharing the file — cannot both observe "under
 * limit" and both insert. (An earlier draft used a Prisma interactive
 * transaction; 20 concurrent calls hit the 5 s transaction timeout. One
 * statement has no transaction bookkeeping to expire and is the simpler
 * correctness argument.)
 *
 * Scope, stated plainly: this is same-host / shared-database-file sharing; it
 * is NOT a cross-host store (Redis or similar is still the P4 swap point). If
 * the store fails, the proxy falls back to the in-memory limiter for a short
 * cooldown (see `src/proxy.ts`) rather than dropping the ceiling.
 */
import { db } from "@/lib/db";
import { rateBucket } from "@/lib/rate-config";

/** Occasional stale-row sweep. Rows from buckets that stopped calling are
 *  removed after both their window and this floor have elapsed. */
export const RATE_CLEANUP_EVERY = 256;
export const RATE_STALE_FLOOR_MS = 3_600_000;

let calls = 0;

/**
 * Shared sliding-window allow. Returns true when this hit is admitted.
 *
 * `now` is epoch ms, passed by the caller so the sliding-window behavior is
 * deterministic in tests and consistent with the in-memory limiter.
 */
export async function allowSharedRate(
  key: string,
  limit: number,
  windowMs: number,
  now: number,
  secret: string,
): Promise<boolean> {
  if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(windowMs) || windowMs <= 0) {
    return false;
  }
  const bucket = rateBucket(key, secret);
  const cutoff = now - windowMs;
  const dueForCleanup = (++calls % RATE_CLEANUP_EVERY) === 0;

  const inserted = await db.$executeRaw`
    INSERT INTO "RateLimitHit" ("bucket", "hitAt")
    SELECT ${bucket}, ${now}
    WHERE (
      SELECT COUNT(*) FROM "RateLimitHit"
      WHERE "bucket" = ${bucket} AND "hitAt" > ${cutoff}
    ) < ${limit}
  `;
  if (inserted === 1 && dueForCleanup) {
    // Bookkeeping only: a failed sweep must not turn an admitted request into
    // a proxy fallback or a denial. Stale rows are invisible to the admission
    // query (it filters `hitAt > cutoff`) until they are swept.
    try {
      await db.rateLimitHit.deleteMany({
        where: { hitAt: { lte: now - Math.max(windowMs, RATE_STALE_FLOOR_MS) } },
      });
    } catch {
      /* best-effort sweep */
    }
  }
  return inserted === 1;
}
