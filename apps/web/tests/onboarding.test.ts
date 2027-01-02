/**
 * Getting-started checklist (P8-2).
 *
 * Pins: steps derive from organisation-scoped counts (branch > 0, staff > 1,
 * patient > 0, consent record > 0, claimed prescription > 0); a fresh org is 0
 * of 5; another organisation's rows never count; the route answers an envelope.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-onboarding-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const onboarding = await import("@/lib/onboarding");

type Principal = import("@/lib/session").Principal;
const ORG_A = "org_onb_a";
const ORG_B = "org_onb_b";
const A: Principal = { authenticated: true, userId: "u_a", role: "owner", organizationId: ORG_A };
const B: Principal = { authenticated: true, userId: "u_b", role: "owner", organizationId: ORG_B };

async function cleanup() {
  await db.consentRecord.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.prescription.deleteMany({ where: { patient: { organizationId: { in: [ORG_A, ORG_B] } } } });
  await db.patient.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.branch.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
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
  await db.organization.create({ data: { id: ORG_A, name: "Onboarding org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Onboarding org B" } });
  await db.user.create({
    data: { organizationId: ORG_A, email: "onb.owner.a@example.invalid", passwordHash: "x", role: "owner" },
  });
  await db.user.create({
    data: { organizationId: ORG_B, email: "onb.owner.b@example.invalid", passwordHash: "x", role: "owner" },
  });
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("getting-started checklist", () => {
  test("a fresh organisation is 0 of 5: staff step needs more than the founder", async () => {
    const status = await onboarding.getOnboardingStatus(A);
    expect(status.total).toBe(5);
    expect(status.doneCount).toBe(0);
    expect(status.allDone).toBe(false);
    const byKey = Object.fromEntries(status.steps.map((s) => [s.key, s]));
    expect(byKey.staff).toMatchObject({ done: false, count: 1 });
    expect(byKey.branch).toMatchObject({ done: false, count: 0 });
    expect(byKey.patient).toMatchObject({ done: false, count: 0 });
    expect(byKey.consent).toMatchObject({ done: false, count: 0 });
    expect(byKey.verification).toMatchObject({ done: false, count: 0 });
  });

  test("each step flips once the organisation has the matching row", async () => {
    await db.branch.create({ data: { organizationId: ORG_A, name: "Main" } });
    await db.user.create({
      data: { organizationId: ORG_A, email: "onb.clin.a@example.invalid", passwordHash: "x", role: "clinician" },
    });
    const patient = await db.patient.create({
      data: { organizationId: ORG_A, name: "Onb patient", ageYears: 40, sex: "female", contexts: "" },
      select: { id: true },
    });
    await db.consentRecord.create({
      data: {
        organizationId: ORG_A,
        patientId: patient.id,
        type: "care_management",
        status: "granted",
        policyVersion: "v1",
      },
    });
    await db.prescription.create({
      data: {
        rawText: "Onb rx",
        verdict: "interaction",
        confidence: 0.9,
        extractionJson: "{}",
        findingsJson: "[]",
        engineSnapshot: "test",
        patientId: patient.id,
        claimedAt: new Date(),
      },
    });

    const status = await onboarding.getOnboardingStatus(A);
    expect(status.doneCount).toBe(5);
    expect(status.allDone).toBe(true);
    const byKey = Object.fromEntries(status.steps.map((s) => [s.key, s]));
    expect(byKey.branch).toMatchObject({ done: true, count: 1 });
    expect(byKey.staff).toMatchObject({ done: true, count: 2 });
    expect(byKey.patient).toMatchObject({ done: true, count: 1 });
    expect(byKey.consent).toMatchObject({ done: true, count: 1 });
    expect(byKey.verification).toMatchObject({ done: true, count: 1 });
  });

  test("another organisation's rows never count", async () => {
    const status = await onboarding.getOnboardingStatus(B);
    expect(status.doneCount).toBe(0);
    expect(status.allDone).toBe(false);
    for (const step of status.steps) expect(step.count).toBe(step.key === "staff" ? 1 : 0);
  });

  test("GET /api/onboarding answers with an envelope after the gate", async () => {
    const { GET } = await import("@/app/api/onboarding/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data: { organizationId: string; steps: unknown[]; total: number; doneCount: number };
    };
    expect(body.ok).toBe(true);
    expect(body.data.organizationId).toBe("org_demo");
    expect(body.data.steps).toHaveLength(5);
    expect(body.data.total).toBe(5);
    expect(body.data.doneCount).toBeGreaterThanOrEqual(0);
  });
});
