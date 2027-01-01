/**
 * Medication reconciliation (P5-27).
 *
 * Pins: add/list/remove a patient-reported medicine organisation-scoped and
 * clinical-only; validation; the summary's text comparison against active-plan
 * medicines (brand or molecule mention) with counts; soft removal hides the
 * item and a second removal is 409; audit rows carry ids only; thin routes 400;
 * the pure helpers.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-recon-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const rec = await import("@/lib/reconciliation");

type Principal = import("@/lib/session").Principal;
function principal(userId: string, role: Principal["role"], organizationId: string): Principal {
  return { authenticated: true, userId, role, organizationId };
}

const ORG_A = "org_rec_a";
const ORG_B = "org_rec_b";

let clinicianA: { id: string };
let viewerA: { id: string };
let clinicianB: { id: string };
let patientA: { id: string };
let patientB: { id: string };
let glycometId: string;
let telmaId: string;
let R: Principal;
let V: Principal;
let FR: Principal;

async function cleanup() {
  const orgs = [ORG_A, ORG_B];
  await db.reportedMedication.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.auditLog.deleteMany({ where: { organizationId: { in: orgs } } });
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
  await db.organization.create({ data: { id: ORG_A, name: "Recon org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Recon org B" } });
  clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "rec.clin.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  viewerA = await db.user.create({
    data: { organizationId: ORG_A, email: "rec.viewer.a@example.invalid", passwordHash: "x", role: "viewer" },
    select: { id: true },
  });
  clinicianB = await db.user.create({
    data: { organizationId: ORG_B, email: "rec.clin.b@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  patientA = await db.patient.create({
    data: { organizationId: ORG_A, name: "Recon patient A", ageYears: 55, sex: "female", contexts: "" },
    select: { id: true },
  });
  patientB = await db.patient.create({
    data: { organizationId: ORG_B, name: "Recon patient B", ageYears: 60, sex: "male", contexts: "" },
    select: { id: true },
  });
  const activePlan = await db.therapyPlan.create({
    data: { patientId: patientA.id, status: "active", label: "A active plan" },
    select: { id: true },
  });
  const oldPlan = await db.therapyPlan.create({
    data: { patientId: patientA.id, status: "completed", label: "A old plan" },
    select: { id: true },
  });
  const g = await db.medication.create({
    data: { planId: activePlan.id, brand: "Glycomet", molecule: "metformin", doseMg: 500, frequencyCode: "BD", timesJson: "[]", durationDays: 30 },
    select: { id: true },
  });
  glycometId = g.id;
  const t = await db.medication.create({
    data: { planId: activePlan.id, brand: "Telma", molecule: "telmisartan", doseMg: 40, frequencyCode: "OD", timesJson: "[]", durationDays: 30 },
    select: { id: true },
  });
  telmaId = t.id;
  await db.medication.create({
    data: { planId: oldPlan.id, brand: "Ecosprin", molecule: "aspirin", doseMg: 75, frequencyCode: "OD", timesJson: "[]", durationDays: 5 },
  });
  await db.therapyPlan.create({ data: { patientId: patientB.id, status: "active", label: "B plan" } });
  R = principal(clinicianA.id, "clinician", ORG_A);
  V = principal(viewerA.id, "viewer", ORG_A);
  FR = principal(clinicianB.id, "clinician", ORG_B);
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("medication reconciliation", () => {
  test("pure helpers: nameKey and reportedMentions", () => {
    expect(rec.nameKey("  Glycomet   500 mg ")).toBe("glycomet 500 mg");
    expect(rec.reportedMentions("Metformin SR 500", { brand: "Glycomet", molecule: "metformin" })).toBe(true);
    expect(rec.reportedMentions("glycomet 500", { brand: "Glycomet", molecule: "metformin" })).toBe(true);
    expect(rec.reportedMentions("Vitamin C", { brand: "Glycomet", molecule: "metformin" })).toBe(false);
    // Too-short tokens never match on their own.
    expect(rec.reportedMentions("ab drug", { brand: "ab", molecule: "xy" })).toBe(false);
  });

  test("add a reported medicine: defaults, validation of source, audit with ids only", async () => {
    const { reported } = await rec.addReportedMedication(R, {
      patientId: patientA.id,
      name: "  Glycomet 500 mg  ",
      doseText: "1 tablet",
      frequencyText: "twice daily",
    });
    expect(reported.name).toBe("Glycomet 500 mg");
    expect(reported.source).toBe("patient_report");
    expect(reported.doseText).toBe("1 tablet");
    expect(reported.frequencyText).toBe("twice daily");
    expect(reported.recordedById).toBe(clinicianA.id);
    expect(reported.recordedByRole).toBe("clinician");

    const row = await db.reportedMedication.findUnique({ where: { id: reported.id } });
    expect(row?.organizationId).toBe(ORG_A);
    expect(row?.removedAt).toBeNull();

    const auditRow = await db.auditLog.findFirst({
      where: { action: "reconciliation.reported_added", organizationId: ORG_A },
    });
    expect(auditRow?.actorId).toBe(clinicianA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({ reportedId: reported.id, patientId: patientA.id });
    expect(auditRow!.metaJson).not.toContain("Glycomet");

    const fromCaregiver = await rec.addReportedMedication(R, {
      patientId: patientA.id,
      name: "Telma 40",
      source: "caregiver_report",
    });
    expect(fromCaregiver.reported.source).toBe("caregiver_report");
    const badSource = await rec
      .addReportedMedication(R, { patientId: patientA.id, name: "x", source: "robot" })
      .catch((e) => e);
    expect(badSource.status).toBe(400);
  });

  test("summary: text match by brand or molecule against the ACTIVE plan only", async () => {
    const s = await rec.reconciliationSummary(R, { patientId: patientA.id });
    const byName = new Map(s.reported.map((r) => [r.name, r]));
    expect(byName.get("Glycomet 500 mg")?.matchedMedicationId).toBe(glycometId);
    expect(byName.get("Telma 40")?.matchedMedicationId).toBe(telmaId);
    expect(s.counts).toEqual({
      reported: 2,
      matched: 2,
      unmatchedReported: 0,
      onPlanNotReported: 0,
      activePlanMedications: 2,
    });
    // The completed plan's medicine (Ecosprin/aspirin) is not in the comparison.
    expect(JSON.stringify(s)).not.toContain("Ecosprin");

    await rec.addReportedMedication(R, { patientId: patientA.id, name: "Vitamin C 500" });
    const s2 = await rec.reconciliationSummary(R, { patientId: patientA.id });
    expect(s2.counts).toEqual({
      reported: 3,
      matched: 2,
      unmatchedReported: 1,
      onPlanNotReported: 0,
      activePlanMedications: 2,
    });
    const vitc = s2.reported.find((r) => r.name === "Vitamin C 500");
    expect(vitc?.matchedMedicationId).toBeNull();

    // Molecule mention matches too, and a plan med no reported name mentions is listed.
    await rec.addReportedMedication(R, { patientId: patientA.id, name: "metformin SR 500" });
    const s3 = await rec.reconciliationSummary(R, { patientId: patientA.id });
    // Glycomet's brand matches one row and its molecule another; Telma still by brand;
    // Vitamin C 500 stays unmatched.
    expect(s3.counts).toEqual({
      reported: 4,
      matched: 3,
      unmatchedReported: 1,
      onPlanNotReported: 0,
      activePlanMedications: 2,
    });
  });

  test("one reported name that mentions two plan medicines matches both", async () => {
    const comboPatient = await db.patient.create({
      data: { organizationId: ORG_A, name: "Recon combo patient", ageYears: 61, sex: "male", contexts: "" },
      select: { id: true },
    });
    const comboPlan = await db.therapyPlan.create({
      data: { patientId: comboPatient.id, status: "active", label: "Combo active plan" },
      select: { id: true },
    });
    await db.medication.create({
      data: { planId: comboPlan.id, brand: "Glycomet", molecule: "metformin", doseMg: 500, frequencyCode: "BD", timesJson: "[]", durationDays: 30 },
    });
    await db.medication.create({
      data: { planId: comboPlan.id, brand: "Telma", molecule: "telmisartan", doseMg: 40, frequencyCode: "OD", timesJson: "[]", durationDays: 30 },
    });
    await rec.addReportedMedication(R, { patientId: comboPatient.id, name: "Glycomet 500 + Telma 40" });
    const s = await rec.reconciliationSummary(R, { patientId: comboPatient.id });
    expect(s.reported).toHaveLength(1);
    expect(s.reported[0].matchedMedicationId).not.toBeNull();
    expect(s.onPlanNotReported).toHaveLength(0);
    expect(s.counts).toEqual({
      reported: 1,
      matched: 1,
      unmatchedReported: 0,
      onPlanNotReported: 0,
      activePlanMedications: 2,
    });
  });

  test("remove: soft delete, second remove 409, unknown/foreign 404, audit ids only", async () => {
    const s = await rec.reconciliationSummary(R, { patientId: patientA.id });
    const vitc = s.reported.find((r) => r.name === "Vitamin C 500")!;
    const removed = await rec.removeReportedMedication(R, { id: vitc.id });
    expect(removed.reportedId).toBe(vitc.id);
    expect(removed.patientId).toBe(patientA.id);
    const row = await db.reportedMedication.findUnique({ where: { id: vitc.id } });
    expect(row?.removedAt).toBeInstanceOf(Date);

    const after = await rec.reconciliationSummary(R, { patientId: patientA.id });
    expect(after.reported.find((r) => r.id === vitc.id)).toBeUndefined();
    expect(after.counts.reported).toBe(3);

    const again = await rec.removeReportedMedication(R, { id: vitc.id }).catch((e) => e);
    expect(again.status).toBe(409);
    const missing = await rec.removeReportedMedication(R, { id: "no-such-id" }).catch((e) => e);
    expect(missing.status).toBe(404);
    const foreign = await rec.removeReportedMedication(FR, { id: vitc.id }).catch((e) => e);
    expect(foreign.status).toBe(404);

    const auditRow = await db.auditLog.findFirst({
      where: { action: "reconciliation.reported_removed", organizationId: ORG_A },
    });
    expect(JSON.parse(auditRow!.metaJson)).toEqual({ reportedId: vitc.id, patientId: patientA.id });
    expect(auditRow!.metaJson).not.toContain("Vitamin");
  });

  test("validation and access: bad input 400, foreign patient 404, viewer 403", async () => {
    const cases: { input: Record<string, unknown>; status: number }[] = [
      { input: { patientId: patientA.id, name: "" }, status: 400 },
      { input: { patientId: patientA.id, name: "   " }, status: 400 },
      { input: { patientId: patientA.id, name: "x".repeat(121) }, status: 400 },
      { input: { patientId: patientA.id, name: "bad\u0000name" }, status: 400 },
      { input: { patientId: patientA.id, name: "ok", doseText: "d".repeat(61) }, status: 400 },
      { input: { patientId: patientA.id, name: "ok", frequencyText: "f".repeat(61) }, status: 400 },
      { input: { patientId: "bad", name: "ok" }, status: 400 },
      { input: { patientId: patientA.id, name: "ok", doseText: 42 }, status: 400 },
    ];
    for (const c of cases) {
      const err = await rec.addReportedMedication(R, c.input).catch((e) => e);
      expect(err).toBeInstanceOf(rec.ReconciliationError);
      expect(err.status).toBe(c.status);
    }
    const foreignAdd = await rec
      .addReportedMedication(R, { patientId: patientB.id, name: "must not land" })
      .catch((e) => e);
    expect(foreignAdd.status).toBe(404);
    const foreignList = await rec.reconciliationSummary(R, { patientId: patientB.id }).catch((e) => e);
    expect(foreignList.status).toBe(404);

    const viewerAdd = await rec.addReportedMedication(V, { patientId: patientA.id, name: "no" }).catch((e) => e);
    expect(viewerAdd.status).toBe(403);
    const viewerList = await rec.reconciliationSummary(V, { patientId: patientA.id }).catch((e) => e);
    expect(viewerList.status).toBe(403);

    // Org B's own (empty) reconciliation for its own patient.
    const b = await rec.reconciliationSummary(FR, { patientId: patientB.id });
    expect(b.reported).toEqual([]);
    expect(b.counts.activePlanMedications).toBe(0);
  });

  test("thin routes: missing patientId / empty bodies answer 400", async () => {
    const { GET, POST } = await import("@/app/api/reconciliation/route");
    const { POST: REMOVE } = await import("@/app/api/reconciliation/remove/route");
    const get = await GET(new Request("http://localhost/api/reconciliation") as never);
    expect(get.status).toBe(400);
    const post = await POST(
      new Request("http://localhost/api/reconciliation", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }) as never,
    );
    expect(post.status).toBe(400);
    const remove = await REMOVE(
      new Request("http://localhost/api/reconciliation/remove", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }) as never,
    );
    expect(remove.status).toBe(400);
  });
});
