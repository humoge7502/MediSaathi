/**
 * SQLite-backed shared web-tier rate limiter (SEC-005 / TD-18).
 *
 * Drives the real Prisma table on a temporary database: HMAC storage,
 * sliding-window expiry, bucket separation, concurrent admission, and the
 * periodic stale-row sweep. The proxy's in-memory fallback/cooldown path is
 * pinned by the configuration tests and the proxy contract.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-rate-store-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;

setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const { allowSharedRate } = await import("@/lib/rate-store");
const { rateBucket } = await import("@/lib/rate-config");

const SECRET = "rate-store-test-secret-16";

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await db.rateLimitHit.deleteMany({});
}, 120_000);

afterAll(async () => {
  await db.rateLimitHit.deleteMany({});
});

describe("allowSharedRate", () => {
  test("stores only an HMAC bucket, never the raw client key", async () => {
    const raw = "w:203.0.113.7:audit-key";
    expect(await allowSharedRate(raw, 5, 60_000, 1_000, SECRET)).toBe(true);
    const rows = await db.rateLimitHit.findMany({ where: { bucket: rateBucket(raw, SECRET) } });
    expect(rows.length).toBe(1);
    expect(rows[0].bucket).not.toContain("203.0.113.7");
    expect(JSON.stringify(rows)).not.toContain(raw);
  });

  test("admits up to the limit, refuses within the window, and recovers after it slides", async () => {
    const key = `w:slide:${Math.random()}`;
    for (let i = 0; i < 5; i++) {
      expect(await allowSharedRate(key, 5, 60_000, 1_000 + i, SECRET)).toBe(true);
    }
    expect(await allowSharedRate(key, 5, 60_000, 2_000, SECRET)).toBe(false);
    expect(await allowSharedRate(key, 5, 60_000, 1_000 + 60_000 + 100, SECRET)).toBe(true);
  });

  test("read and write buckets do not consume each other's budget", async () => {
    const suffix = Math.random();
    expect(await allowSharedRate(`r:${suffix}`, 1, 60_000, 1_000, SECRET)).toBe(true);
    expect(await allowSharedRate(`w:${suffix}`, 1, 60_000, 1_001, SECRET)).toBe(true);
    expect(await allowSharedRate(`r:${suffix}`, 1, 60_000, 1_002, SECRET)).toBe(false);
  });

  test("concurrent callers share one budget: exactly limit admissions", async () => {
    const key = `w:concurrent:${Math.random()}`;
    const results = await Promise.all(
      Array.from({ length: 20 }, () => allowSharedRate(key, 5, 60_000, 1_000, SECRET)),
    );
    expect(results.filter(Boolean).length).toBe(5);
    expect(await db.rateLimitHit.count({ where: { bucket: rateBucket(key, SECRET) } })).toBe(5);
  });

  test("a periodic sweep removes rows from buckets that stopped calling", async () => {
    await db.rateLimitHit.create({ data: { bucket: "stale-rate-store-test", hitAt: 1 } });
    for (let i = 0; i < 256; i++) {
      expect(await allowSharedRate(`w:cleanup:${i}`, 1_000, 60_000, 10_000_000 + i, SECRET)).toBe(true);
    }
    expect(await db.rateLimitHit.count({ where: { bucket: "stale-rate-store-test" } })).toBe(0);
  });
});
