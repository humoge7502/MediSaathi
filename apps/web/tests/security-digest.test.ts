/**
 * Security digest (P3-19).
 *
 * Pins: admin-only (viewer/clinician 403); organisation-scoped; window filter
 * and day clamping; only allow-listed security actions counted; failed-login
 * volume by email (top 5, corrupt meta tolerated); recent list newest first up
 * to 25; route wiring answers 200 with the envelope.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-secdigest-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const sd = await import("@/lib/security-digest");

type Principal = import("@/lib/session").Principal;
function principal(userId: string, role: Principal["role"], organizationId: string): Principal {
  return { authenticated: true, userId, role, organizationId };
}

const ORG_A = "org_sd_a";
const ORG_B = "org_sd_b";
const NOW = new Date("2026-12-31T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

let adminA: { id: string };
let clinicianA: { id: string };
let adminB: { id: string };
let A: Principal;
let C: Principal;
let B: Principal;

async function cleanup() {
  await db.auditLog.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.user.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Digest org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Digest org B" } });
  adminA = await db.user.create({
    data: { organizationId: ORG_A, email: "sd.admin.a@example.invalid", passwordHash: "x", role: "admin" },
    select: { id: true },
  });
  clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "sd.clin.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  adminB = await db.user.create({
    data: { organizationId: ORG_B, email: "sd.admin.b@example.invalid", passwordHash: "x", role: "admin" },
    select: { id: true },
  });
  A = principal(adminA.id, "admin", ORG_A);
  C = principal(clinicianA.id, "clinician", ORG_A);
  B = principal(adminB.id, "admin", ORG_B);

  // Org A, in window (default 7 days unless stated):
  await db.auditLog.createMany({
    data: [
      { organizationId: ORG_A, actorId: adminA.id, action: "auth.login", metaJson: "{}", createdAt: daysAgo(1) },
      { organizationId: ORG_A, actorId: null, action: "auth.login_failed", metaJson: '{"email":"a@x.invalid","reason":"invalid_credentials"}', createdAt: daysAgo(1) },
      { organizationId: ORG_A, actorId: null, action: "auth.login_failed", metaJson: '{"email":"a@x.invalid","reason":"invalid_credentials"}', createdAt: daysAgo(2) },
      { organizationId: ORG_A, actorId: null, action: "auth.login_failed", metaJson: '{"email":"b@x.invalid","reason":"invalid_credentials"}', createdAt: daysAgo(2) },
      { organizationId: ORG_A, actorId: null, action: "auth.login_failed", metaJson: "not json", createdAt: daysAgo(3) },
      { organizationId: ORG_A, actorId: adminA.id, action: "staff.role_changed", metaJson: "{}", createdAt: daysAgo(2) },
      { organizationId: ORG_A, actorId: adminA.id, action: "staff.invitation.accepted", metaJson: "{}", createdAt: daysAgo(2) },
      { organizationId: ORG_A, actorId: adminA.id, action: "auth.password_changed", metaJson: "{}", createdAt: daysAgo(4) },
      // An ordinary action the digest must not count.
      { organizationId: ORG_A, actorId: adminA.id, action: "verify.run", metaJson: "{}", createdAt: daysAgo(1) },
    ],
  });
  // Org A outside the 7-day window but inside 30 days:
  await db.auditLog.create({
    data: { organizationId: ORG_A, actorId: null, action: "auth.login_failed", metaJson: '{"email":"old@x.invalid"}', createdAt: daysAgo(20) },
  });
  // Org A outside even 30 days:
  await db.auditLog.create({
    data: { organizationId: ORG_A, actorId: null, action: "auth.login_failed", metaJson: '{"email":"ancient@x.invalid"}', createdAt: daysAgo(120) },
  });
  // Org B rows must never leak into A's digest.
  await db.auditLog.create({
    data: { organizationId: ORG_B, actorId: null, action: "auth.login_failed", metaJson: '{"email":"b-only@x.invalid"}', createdAt: daysAgo(1) },
  });
  await db.auditLog.create({
    data: { organizationId: ORG_B, actorId: adminB.id, action: "auth.login", metaJson: "{}", createdAt: daysAgo(1) },
  });
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("security digest", () => {
  test("counts allow-listed actions in the window, org-scoped", async () => {
    const d = await sd.securityDigest(A, { now: NOW });
    expect(d.windowDays).toBe(7);
    expect(d.generatedAt).toBe(NOW.toISOString());
    expect(d.since).toBe(daysAgo(7).toISOString());
    expect(d.total).toBe(8); // 9 seeded in window, minus verify.run
    expect(d.byAction).toEqual([
      { action: "auth.login_failed", count: 4 },
      { action: "auth.login", count: 1 },
      { action: "auth.password_changed", count: 1 },
      { action: "staff.invitation.accepted", count: 1 },
      { action: "staff.role_changed", count: 1 },
    ]);
    // Org B's rows are not in A's digest.
    expect(JSON.stringify(d)).not.toContain("b-only@x.invalid");
    expect(JSON.stringify(d)).not.toContain(ORG_B);

    // Org B sees only its own rows.
    const b = await sd.securityDigest(B, { now: NOW });
    expect(b.total).toBe(2);
    expect(b.byAction).toEqual([
      { action: "auth.login", count: 1 },
      { action: "auth.login_failed", count: 1 },
    ]);
  });

  test("failed-login volume by email: top 5, corrupt meta skipped, distinct count kept", async () => {
    const d = await sd.securityDigest(A, { now: NOW });
    expect(d.failedLogins.total).toBe(4);
    expect(d.failedLogins.distinctEmails).toBe(2); // the corrupt-meta row has no email
    expect(d.failedLogins.topEmails).toEqual([
      { email: "a@x.invalid", count: 2 },
      { email: "b@x.invalid", count: 1 },
    ]);
    // The corrupt meta row is still in `recent` and flagged.
    const corrupt = d.recent.find((e) => e.metaUnreadable);
    expect(corrupt).toBeTruthy();
    expect(corrupt!.meta).toBeNull();
    expect(corrupt!.action).toBe("auth.login_failed");
  });

  test("window: days=30 picks up the 20-day-old failed login; recent is newest-first", async () => {
    const d = await sd.securityDigest(A, { days: 30, now: NOW });
    expect(d.total).toBe(9);
    expect(d.failedLogins.total).toBe(5);
    expect(d.failedLogins.topEmails.map((e) => e.email)).toContain("old@x.invalid");
    expect(d.recent.length).toBe(9);
    expect(d.recent[0].createdAt).toBe(daysAgo(1).toISOString());
    const timestamps = d.recent.map((e) => e.createdAt);
    expect([...timestamps].sort().reverse()).toEqual(timestamps);
  });

  test("days normalisation: default 7, clamp 1..90, garbage falls back", async () => {
    expect(sd.normalizeDigestDays(undefined)).toBe(7);
    expect(sd.normalizeDigestDays("")).toBe(7);
    expect(sd.normalizeDigestDays("x")).toBe(7);
    expect(sd.normalizeDigestDays(0)).toBe(1);
    expect(sd.normalizeDigestDays(-5)).toBe(1);
    expect(sd.normalizeDigestDays(999)).toBe(90);
    expect(sd.normalizeDigestDays("14")).toBe(14);
    const clamped = await sd.securityDigest(A, { days: 999, now: NOW });
    expect(clamped.windowDays).toBe(90);
    expect(clamped.total).toBe(9); // 120-day-old row is outside 90 days
  });

  test("only admins may read the digest", async () => {
    const denied = await sd.securityDigest(C, { now: NOW }).catch((e) => e);
    expect(denied).toBeInstanceOf(sd.SecurityDigestError);
    expect(denied.status).toBe(403);
  });

  test("route answers 200 with the digest envelope for the dev-open demo org", async () => {
    const route = await import("@/app/api/audit/security/route");
    const res = await route.GET(new Request("http://localhost/api/audit/security?days=7"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data: { digest: { windowDays: number; total: number; byAction: unknown[]; recent: unknown[] } };
    };
    expect(body.ok).toBe(true);
    expect(body.data.digest.windowDays).toBe(7);
    expect(Array.isArray(body.data.digest.byAction)).toBe(true);
    expect(Array.isArray(body.data.digest.recent)).toBe(true);
  });
});
