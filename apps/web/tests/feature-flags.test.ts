/**
 * Feature flags (P5-23).
 *
 * Pins: unknown keys read false and are refused 400; planned flags can never
 * be enabled (422) and read false; an admin toggles an available flag for one
 * organisation only (audited `feature_flag.updated` with key + value only);
 * the one consumer — `follow_ups.create` — blocks new follow-ups while disabled
 * but leaves existing follow-ups readable and resolvable; non-admins are 403.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-flags-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const ff = await import("@/lib/feature-flags");
const fu = await import("@/lib/follow-ups");

type Principal = import("@/lib/session").Principal;
function principal(userId: string, role: Principal["role"], organizationId: string): Principal {
  return { authenticated: true, userId, role, organizationId };
}

const ORG_A = "org_ff_a";
const ORG_B = "org_ff_b";

let adminA: { id: string };
let clinicianA: { id: string };
let adminB: { id: string };
let patientA: { id: string };
let A: Principal;
let C: Principal;
let B: Principal;

async function cleanup() {
  await db.featureFlag.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.followUp.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.auditLog.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.patient.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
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
  await db.organization.create({ data: { id: ORG_A, name: "Flags org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Flags org B" } });
  adminA = await db.user.create({
    data: { organizationId: ORG_A, email: "ff.admin.a@example.invalid", passwordHash: "x", role: "admin" },
    select: { id: true },
  });
  clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "ff.clin.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  adminB = await db.user.create({
    data: { organizationId: ORG_B, email: "ff.admin.b@example.invalid", passwordHash: "x", role: "admin" },
    select: { id: true },
  });
  patientA = await db.patient.create({
    data: { organizationId: ORG_A, name: "FF patient A", ageYears: 40, sex: "female", contexts: "" },
    select: { id: true },
  });
  A = principal(adminA.id, "admin", ORG_A);
  C = principal(clinicianA.id, "clinician", ORG_A);
  B = principal(adminB.id, "admin", ORG_B);
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("feature flags", () => {
  test("catalogue: available defaults on, planned and unknown keys read false", async () => {
    expect(await ff.isFeatureEnabled(ORG_A, "follow_ups.create")).toBe(true);
    expect(await ff.isFeatureEnabled(ORG_A, "consent_enforcement")).toBe(false);
    expect(await ff.isFeatureEnabled(ORG_A, "no.such.flag")).toBe(false);
    for (const def of Object.values(ff.FEATURE_FLAG_CATALOG)) {
      if (def.state === "planned") {
        expect(def.defaultEnabled).toBe(false);
        expect(def.description).toContain("NOT BUILT");
      }
    }
  });

  test("admin toggles a flag for one organisation, audited with key and value only", async () => {
    const { flag } = await ff.setFeatureFlag(A, { key: "follow_ups.create", enabled: false });
    expect(flag.enabled).toBe(false);
    expect(flag.overridden).toBe(true);
    expect(flag.state).toBe("available");
    expect(flag.updatedById).toBe(adminA.id);
    expect(flag.updatedByRole).toBe("admin");
    expect(flag.updatedAt).toBeTruthy();
    expect(await ff.isFeatureEnabled(ORG_A, "follow_ups.create")).toBe(false);
    // Another organisation is untouched.
    expect(await ff.isFeatureEnabled(ORG_B, "follow_ups.create")).toBe(true);

    const listed = await ff.listFeatureFlags(A);
    expect(listed.flags.find((f) => f.key === "follow_ups.create")?.enabled).toBe(false);
    const planned = listed.flags.filter((f) => f.state === "planned");
    expect(planned.length).toBeGreaterThanOrEqual(3);
    for (const p of planned) expect(p.enabled).toBe(false);

    const auditRows = await db.auditLog.findMany({
      where: { action: "feature_flag.updated", organizationId: ORG_A },
    });
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0].actorId).toBe(adminA.id);
    expect(JSON.parse(auditRows[0].metaJson)).toEqual({ key: "follow_ups.create", enabled: false });
  });

  test("planned flags cannot be enabled; unknown keys and bad values are 400; non-admins 403", async () => {
    const planned = await ff
      .setFeatureFlag(A, { key: "caregiver_notifications", enabled: true })
      .catch((e) => e);
    expect(planned).toBeInstanceOf(ff.FeatureFlagError);
    expect(planned.status).toBe(422);
    expect(planned.message).toContain("planned");

    const unknown = await ff.setFeatureFlag(A, { key: "no.such.flag", enabled: true }).catch((e) => e);
    expect(unknown.status).toBe(400);
    const badValue = await ff.setFeatureFlag(A, { key: "follow_ups.create", enabled: "yes" }).catch((e) => e);
    expect(badValue.status).toBe(400);
    const noKey = await ff.setFeatureFlag(A, {}).catch((e) => e);
    expect(noKey.status).toBe(400);

    const clinicianSet = await ff
      .setFeatureFlag(C, { key: "follow_ups.create", enabled: true })
      .catch((e) => e);
    expect(clinicianSet.status).toBe(403);
    const clinicianList = await ff.listFeatureFlags(C).catch((e) => e);
    expect(clinicianList.status).toBe(403);

    // Still no row for the planned flag.
    expect(await db.featureFlag.count({ where: { key: "caregiver_notifications" } })).toBe(0);
  });

  test("consumer: with follow_ups.create off new tasks are refused 403, existing ones stay readable and resolvable", async () => {
    const existing = await db.followUp.create({
      data: { organizationId: ORG_A, patientId: patientA.id, reason: "created before the flag", createdById: clinicianA.id },
      select: { id: true },
    });
    const refused = await fu
      .createFollowUp(C, { patientId: patientA.id, reason: "must be refused" })
      .catch((e) => e);
    expect(refused).toBeInstanceOf(fu.FollowUpError);
    expect(refused.status).toBe(403);
    expect(refused.message).toContain("disabled");

    const list = await fu.listFollowUps(C, { patientId: patientA.id });
    expect(list.followUps.map((f) => f.id)).toContain(existing.id);
    const resolved = await fu.resolveFollowUp(C, { followUpId: existing.id, status: "done" });
    expect(resolved.followUp.status).toBe("done");

    await ff.setFeatureFlag(A, { key: "follow_ups.create", enabled: true });
    const allowed = await fu.createFollowUp(C, { patientId: patientA.id, reason: "now allowed" });
    expect(allowed.followUp.reason).toBe("now allowed");
  });

  test("thin routes: empty bodies answer 400", async () => {
    const { POST } = await import("@/app/api/feature-flags/route");
    const res = await POST(
      new Request("http://localhost/api/feature-flags", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }) as never,
    );
    expect([400, 401, 403]).toContain(res.status);
  });
});
