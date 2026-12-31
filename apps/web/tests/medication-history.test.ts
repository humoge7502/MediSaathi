/**
 * Medication history (P5-29).
 *
 * Pins: plans newest-first with medicines and dose counts; tolerant timesJson
 * parse; totals; foreign patient 404; viewer 403; missing patientId 400;
 * patient with no plans → zeros; route 400 without patientId.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-medhist-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const mh = await import("@/lib/medication-history");

type Principal = import("@/lib/session").Principal;
function principal(userId: string, role: Principal["role"], organizationId: string): Principal {
  return { authenticated: true, userId, role, organizationId };
}

const ORG_A = "org_mh_a";
const ORG_B = "org_mh_b";

let clinicianA: { id: string };
let viewerA: { id: string };
let clinicianB: { id: string };
let patientA: { id: string };
let patientB: { id: string };
let patientEmpty: { id: string };
let R: Principal;
let V: Principal;
let FR: Principal;

async function cleanup() {
  const orgs = [ORG_A, ORG_B];
  const patients = await db.patient.findMany({ where: { organizationId: { in: orgs } }, select: { id: true } });
  const pids = patients.map((p) => p.id);
  const plans = await db.therapyPlan.findMany({ where: { patientId: { in: pids } }, select: { id: true } });
  const planIds = plans.map((p) => p.id);
  const meds = await db.medication.findMany({ where: { planId: { in: planIds } }, select: { id: true } });
  await db.dose.deleteMany({ where: { medicationId: { in: meds.map((m) => m.id) } } });
  await db.medication.deleteMany({ where: { planId: { in: planIds } } });
  await db.therapyPlan.deleteMany({ where: { patientId: { in: pids } } });
  await db.patient.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.user.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.organization.deleteMany({ where: { id: { in: orgs } } });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Medhist org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Medhist org B" } });
  clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "mh.clin.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  viewerA = await db.user.create({
    data: { organizationId: ORG_A, email: "mh.viewer.a@example.invalid", passwordHash: "x", role: "viewer" },
    select: { id: true },
  });
  clinicianB = await db.user.create({
    data: { organizationId: ORG_B, email: "mh.clin.b@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  patientA = await db.patient.create({
    data: { organizationId: ORG_A, name: "Medhist patient A", ageYears: 54, sex: "female", contexts: "" },
    select: { id: true },
  });
  patientB = await db.patient.create({
    data: { organizationId: ORG_B, name: "Medhist patient B", ageYears: 60, sex: "male", contexts: "" },
    select: { id: true },
  });
  patientEmpty = await db.patient.create({
    data: { organizationId: ORG_A, name: "Medhist patient empty", ageYears: 30, sex: "male", contexts: "" },
    select: { id: true },
  });

  const activePlan = await db.therapyPlan.create({
    data: { patientId: patientA.id, status: "active", label: "Active plan" },
    select: { id: true },
  });
  const m1 = await db.medication.create({
    data: {
      planId: activePlan.id,
      brand: "Glycomet",
      molecule: "metformin",
      doseMg: 500,
      frequencyCode: "BD",
      timesJson: '["08:00","20:00"]',
      durationDays: 30,
      instructions: "after food",
    },
    select: { id: true },
  });
  await db.medication.create({
    data: {
      planId: activePlan.id,
      brand: "Telma",
      molecule: "telmisartan",
      doseMg: 40,
      frequencyCode: "OD",
      timesJson: "not json",
      durationDays: 30,
    },
  });
  await db.dose.createMany({
    data: [
      { medicationId: m1.id, scheduledAt: new Date("2026-12-01T08:00:00Z"), status: "taken" },
      { medicationId: m1.id, scheduledAt: new Date("2026-12-01T20:00:00Z"), status: "taken" },
      { medicationId: m1.id, scheduledAt: new Date("2026-12-02T08:00:00Z"), status: "missed" },
    ],
  });
  const oldPlan = await db.therapyPlan.create({
    data: {
      patientId: patientA.id,
      status: "completed",
      label: "Old plan",
      createdAt: new Date("2026-11-01T00:00:00Z"),
    },
    select: { id: true },
  });
  await db.medication.create({
    data: {
      planId: oldPlan.id,
      brand: "Ecosprin",
      molecule: "aspirin",
      doseMg: 75,
      frequencyCode: "OD",
      timesJson: '["09:00"]',
      durationDays: 5,
    },
  });
  const bPlan = await db.therapyPlan.create({
    data: { patientId: patientB.id, status: "active", label: "B plan" },
    select: { id: true },
  });
  await db.medication.create({
    data: {
      planId: bPlan.id,
      brand: "B med",
      molecule: "bmol",
      doseMg: 10,
      frequencyCode: "OD",
      timesJson: "[]",
      durationDays: 1,
    },
  });
  R = principal(clinicianA.id, "clinician", ORG_A);
  V = principal(viewerA.id, "viewer", ORG_A);
  FR = principal(clinicianB.id, "clinician", ORG_B);
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("medication history", () => {
  test("parseTimes is tolerant", () => {
    expect(mh.parseTimes('["08:00","20:00"]')).toEqual(["08:00", "20:00"]);
    expect(mh.parseTimes("not json")).toEqual([]);
    expect(mh.parseTimes('{"a":1}')).toEqual([]);
    expect(mh.parseTimes('[1,"09:00",null]')).toEqual(["09:00"]);
  });

  test("plans newest first with medicines, dose counts and totals", async () => {
    const h = await mh.medicationHistory(R, { patientId: patientA.id });
    expect(h.patientId).toBe(patientA.id);
    expect(h.plans.map((p) => p.label)).toEqual(["Active plan", "Old plan"]);
    expect(h.plans[0].medications.map((m) => m.brand)).toEqual(["Glycomet", "Telma"]);
    const glycomet = h.plans[0].medications.find((m) => m.brand === "Glycomet")!;
    expect(glycomet.times).toEqual(["08:00", "20:00"]);
    expect(glycomet.instructions).toBe("after food");
    expect(glycomet.doseCounts).toEqual({ total: 3, taken: 2, skipped: 0, missed: 1, pending: 0 });
    const telma = h.plans[0].medications.find((m) => m.brand === "Telma")!;
    expect(telma.times).toEqual([]);
    expect(telma.doseCounts).toEqual({ total: 0, taken: 0, skipped: 0, missed: 0, pending: 0 });
    expect(h.plans[1].status).toBe("completed");
    expect(h.plans[1].medications[0].brand).toBe("Ecosprin");
    expect(h.totals).toEqual({ plans: 2, medications: 3, doses: 3 });
    expect(h.plans[0].createdAt > h.plans[1].createdAt).toBe(true);
  });

  test("scope: foreign patient 404, viewer 403, missing patientId 400, other org sees its own", async () => {
    const foreign = await mh.medicationHistory(R, { patientId: patientB.id }).catch((e) => e);
    expect(foreign).toBeInstanceOf(mh.MedicationHistoryError);
    expect(foreign.status).toBe(404);
    const viewer = await mh.medicationHistory(V, { patientId: patientA.id }).catch((e) => e);
    expect(viewer.status).toBe(403);
    const missing = await mh.medicationHistory(R, {}).catch((e) => e);
    expect(missing.status).toBe(400);
    const b = await mh.medicationHistory(FR, { patientId: patientB.id });
    expect(b.plans).toHaveLength(1);
    expect(b.totals).toEqual({ plans: 1, medications: 1, doses: 0 });
  });

  test("a patient with no plans gets zeros, not an error", async () => {
    const h = await mh.medicationHistory(R, { patientId: patientEmpty.id });
    expect(h.plans).toEqual([]);
    expect(h.totals).toEqual({ plans: 0, medications: 0, doses: 0 });
  });

  test("route: GET without patientId answers 400", async () => {
    const route = await import("@/app/api/patients/history/route");
    const res = await route.GET(new Request("http://localhost/api/patients/history") as never);
    expect(res.status).toBe(400);
  });
});
