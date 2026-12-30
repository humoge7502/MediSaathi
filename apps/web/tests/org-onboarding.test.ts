/**
 * Organisation registration service + route (P8-1).
 *
 * Pins: one transaction creates the organisation and its first owner (role
 * owner, scrypt hash, normalised email); a session is issued for the new owner;
 * the audit row `org.registered` is attributed to that owner and the org;
 * duplicate emails are refused 409 with no orphan organisation; invalid input
 * is 400 with no rows written; the public route refuses a bad body with 400.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-org-onboarding-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const onboarding = await import("@/lib/org-onboarding");
const session = await import("@/lib/session");

const PASSWORD = "correct horse battery staple 42";
const createdOrgIds: string[] = [];

async function countOrgs(): Promise<number> {
  return db.organization.count();
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
}, 120_000);

afterAll(async () => {
  if (createdOrgIds.length) {
    await db.auditLog.deleteMany({ where: { organizationId: { in: createdOrgIds } } });
    await db.session.deleteMany({ where: { user: { organizationId: { in: createdOrgIds } } } });
    await db.user.deleteMany({ where: { organizationId: { in: createdOrgIds } } });
    await db.organization.deleteMany({ where: { id: { in: createdOrgIds } } });
  }
}, 60_000);

describe("registerOrganisation", () => {
  test("creates the organisation + owner in one call, hashes the password, issues a session and audits", async () => {
    const r = await onboarding.registerOrganisation({
      organizationName: "  OnbTest Clinic  ",
      email: "  Owner@OnbTest.Invalid ",
      password: PASSWORD,
    });
    createdOrgIds.push(r.organizationId);

    expect(r.user.email).toBe("owner@onbtest.invalid");
    expect(r.user.role).toBe("owner");

    const org = await db.organization.findUnique({ where: { id: r.organizationId } });
    expect(org?.name).toBe("OnbTest Clinic");

    const user = await db.user.findUnique({ where: { id: r.user.id } });
    expect(user?.organizationId).toBe(r.organizationId);
    expect(user?.role).toBe("owner");
    expect(user?.passwordHash.startsWith("scrypt$")).toBe(true);
    expect(user?.passwordHash).not.toContain(PASSWORD);
    expect(user?.disabledAt).toBeNull();

    const principal = await session.principalFromToken(r.token);
    expect(principal).not.toBeNull();
    expect(principal?.userId).toBe(r.user.id);
    expect(principal?.organizationId).toBe(r.organizationId);
    expect(principal?.role).toBe("owner");
    expect(principal?.authenticated).toBe(true);

    const auditRow = await db.auditLog.findFirst({
      where: { action: "org.registered", organizationId: r.organizationId },
    });
    expect(auditRow?.actorId).toBe(r.user.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      organizationName: "OnbTest Clinic",
      role: "owner",
    });
  });

  test("refuses a duplicate email 409 and writes no orphan organisation", async () => {
    const first = await onboarding.registerOrganisation({
      organizationName: "OnbTest Dup One",
      email: "dup@onbtest.invalid",
      password: PASSWORD,
    });
    createdOrgIds.push(first.organizationId);

    const before = await countOrgs();
    const err = await onboarding
      .registerOrganisation({
        organizationName: "OnbTest Dup Two",
        email: "DUP@onbtest.invalid",
        password: PASSWORD,
      })
      .catch((e) => e);
    expect(err).toBeInstanceOf(onboarding.OrgOnboardingError);
    expect(err.status).toBe(409);
    expect(await countOrgs()).toBe(before);
  });

  test("refuses invalid input 400 without writing rows", async () => {
    const before = await countOrgs();
    const cases = [
      { organizationName: "", email: "ok@onbtest.invalid", password: PASSWORD },
      { organizationName: "x".repeat(121), email: "ok@onbtest.invalid", password: PASSWORD },
      { organizationName: "bad\u0000name", email: "ok@onbtest.invalid", password: PASSWORD },
      { organizationName: "OnbTest Bad", email: "not-an-email", password: PASSWORD },
      { organizationName: "OnbTest Bad", email: "a@b", password: PASSWORD },
      { organizationName: "OnbTest Bad", email: "ok@onbtest.invalid", password: "short" },
      { organizationName: "OnbTest Bad", email: "ok@onbtest.invalid", password: "aaaaaaaaaaaaaaaa" },
      {
        organizationName: "OnbTest Bad",
        email: "same-as-pass@onbtest.invalid",
        password: "same-as-pass@onbtest.invalid",
      },
    ];
    for (const input of cases) {
      const err = await onboarding.registerOrganisation(input).catch((e) => e);
      expect(err).toBeInstanceOf(onboarding.OrgOnboardingError);
      expect(err.status).toBe(400);
    }
    expect(await countOrgs()).toBe(before);
  });

  test("POST /api/auth/register refuses an empty or invalid body with 400 after parsing", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    for (const body of ["{}", JSON.stringify({ organizationName: "OnbTest Route" })]) {
      const res = await POST(
        new Request("http://localhost/api/auth/register", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
        }) as never,
      );
      expect(res.status).toBe(400);
    }
  });
});
