/**
 * Multi-patient registry service (organisation-scoped list/create/select).
 * The active-patient cookie itself is exercised over real HTTP by e2e-auth;
 * these tests pin role checks, org isolation, validation and audit attribution.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-patients-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const patients = await import("@/lib/patients");
type Principal = import("@/lib/session").Principal;

const ORG_A = "org_patients_a";
const ORG_B = "org_patients_b";
let A: Principal;
let Clin: Principal;
let Viewer: Principal;
let B: Principal;
let a1Id = "";
let a2Id = "";
let b1Id = "";

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await db.organization.create({ data: { id: ORG_A, name: "Patients A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Patients B" } });
  const mk = async (organizationId: string, email: string, role: string) =>
    db.user.create({
      data: { organizationId, email, passwordHash: "x", role },
      select: { id: true },
    });
  const adminA = await mk(ORG_A, "patients.admin.a@example.invalid", "admin");
  const clinicianA = await mk(ORG_A, "patients.clinician.a@example.invalid", "clinician");
  const viewerA = await mk(ORG_A, "patients.viewer.a@example.invalid", "viewer");
  const adminB = await mk(ORG_B, "patients.admin.b@example.invalid", "admin");
  A = { organizationId: ORG_A, userId: adminA.id, role: "admin", authenticated: true };
  Clin = { organizationId: ORG_A, userId: clinicianA.id, role: "clinician", authenticated: true };
  Viewer = { organizationId: ORG_A, userId: viewerA.id, role: "viewer", authenticated: true };
  B = { organizationId: ORG_B, userId: adminB.id, role: "admin", authenticated: true };
  const a1 = await db.patient.create({
    data: { organizationId: ORG_A, name: "Alpha", ageYears: 50, sex: "female", contexts: "heart_failure" },
    select: { id: true },
  });
  const a2 = await db.patient.create({
    data: { organizationId: ORG_A, name: "Beta", ageYears: 32, sex: "male", contexts: "" },
    select: { id: true },
  });
  const b1 = await db.patient.create({
    data: { organizationId: ORG_B, name: "Gamma", ageYears: 60, sex: "female", contexts: "" },
    select: { id: true },
  });
  a1Id = a1.id;
  a2Id = a2.id;
  b1Id = b1.id;
}, 120_000);

afterAll(async () => {
  await db.auditLog.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.patient.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.user.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
});

describe("patient registry service", () => {
  test("lists only the caller's organisation, clinical roles only", async () => {
    const a = await patients.listPatients(A);
    expect(a.patients.map((p) => p.name)).toEqual(["Alpha", "Beta"]);
    expect(a.activePatientId).toBe(a1Id);
    expect(a.patients.find((p) => p.id === a1Id)?.active).toBe(true);
    const byClin = await patients.listPatients(Clin);
    expect(byClin.patients.map((p) => p.id)).toEqual([a1Id, a2Id]);
    const b = await patients.listPatients(B);
    expect(b.patients.map((p) => p.name)).toEqual(["Gamma"]);
    const denied = await patients.listPatients(Viewer).catch((e) => e);
    expect(denied).toBeInstanceOf(patients.PatientError);
    expect(denied.status).toBe(403);
  });

  test("creates an organisation-scoped patient, dedupes contexts, and audits", async () => {
    const p = await patients.createPatient(A, {
      name: "  New Patient  ",
      ageYears: 44,
      sex: "female",
      contexts: ["pregnancy", "heart_failure", "pregnancy"],
    });
    expect(p.name).toBe("New Patient");
    expect(p.ageYears).toBe(44);
    expect(p.sex).toBe("female");
    expect(p.contexts).toEqual(["pregnancy", "heart_failure"]);
    const row = await db.patient.findUnique({ where: { id: p.id } });
    expect(row?.organizationId).toBe(ORG_A);
    expect(row?.contexts).toBe("pregnancy,heart_failure");
    const auditRow = await db.auditLog.findFirst({
      where: { action: "patient.created", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow?.actorId).toBe(A.userId);
  });

  test("rejects invalid fields, unknown contexts and non-clinical roles without creating rows", async () => {
    const before = await db.patient.count({ where: { organizationId: ORG_A } });
    for (const input of [
      { name: "" },
      { name: "x".repeat(121) },
      { name: "Age Bad", ageYears: -1 },
      { name: "Age Bad", ageYears: 121 },
      { name: "Age Bad", ageYears: 1.5 },
      { name: "Sex Bad", sex: "unknown" },
      { name: "Context Bad", contexts: "pregnancy" },
      { name: "Context Bad", contexts: ["not_a_context"] },
    ]) {
      const err = await patients.createPatient(A, input).catch((e) => e);
      expect(err).toBeInstanceOf(patients.PatientError);
      expect(err.status).toBe(400);
    }
    const denied = await patients.createPatient(Viewer, { name: "Viewer Patient" }).catch((e) => e);
    expect(denied).toBeInstanceOf(patients.PatientError);
    expect(denied.status).toBe(403);
    expect(await db.patient.count({ where: { organizationId: ORG_A } })).toBe(before);
  });

  test("selects only a same-organisation patient; foreign and malformed ids are refused", async () => {
    const selected = await patients.selectPatient(A, { patientId: a2Id });
    expect(selected).toEqual({ id: a2Id, name: "Beta" });
    const auditRow = await db.auditLog.findFirst({
      where: { action: "patient.selected", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow?.actorId).toBe(A.userId);
    expect(JSON.parse(auditRow!.metaJson)).toMatchObject({ patientId: a2Id });
    const foreign = await patients.selectPatient(A, { patientId: b1Id }).catch((e) => e);
    expect(foreign).toBeInstanceOf(patients.PatientError);
    expect(foreign.status).toBe(404);
    const malformed = await patients.selectPatient(A, { patientId: "bad" }).catch((e) => e);
    expect(malformed).toBeInstanceOf(patients.PatientError);
    expect(malformed.status).toBe(400);
    const denied = await patients.selectPatient(Viewer, { patientId: a2Id }).catch((e) => e);
    expect(denied).toBeInstanceOf(patients.PatientError);
    expect(denied.status).toBe(403);
  });
});

describe("patient edit (updatePatient)", () => {
  test("updates a same-organisation patient, audits field names only, and reflects the change", async () => {
    const before = await db.patient.findUnique({ where: { id: a2Id } });
    expect(before?.name).toBe("Beta");
    const updated = await patients.updatePatient(A, {
      patientId: a2Id,
      name: "  Beta Two  ",
      ageYears: 33,
      sex: "other",
      contexts: ["pregnancy"],
    });
    expect(updated.name).toBe("Beta Two");
    expect(updated.ageYears).toBe(33);
    expect(updated.sex).toBe("other");
    expect(updated.contexts).toEqual(["pregnancy"]);
    expect(updated.active).toBe(false); // active patient is still a1

    const row = await db.patient.findUnique({ where: { id: a2Id } });
    expect(row?.name).toBe("Beta Two");
    expect(row?.ageYears).toBe(33);
    expect(row?.sex).toBe("other");
    expect(row?.contexts).toBe("pregnancy");

    const auditRow = await db.auditLog.findFirst({
      where: { action: "patient.updated", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(auditRow?.actorId).toBe(A.userId);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      patientId: a2Id,
      fields: ["name", "ageYears", "sex", "contexts"],
    });
    // Field names only — no patient values in the audit metadata.
    expect(auditRow!.metaJson).not.toContain("Beta Two");
    expect(auditRow!.metaJson).not.toContain("pregnancy");
  });

  test("a partial edit leaves other fields unchanged; identical values are a no-op with no audit row", async () => {
    const partial = await patients.updatePatient(Clin, { patientId: a2Id, ageYears: 34 });
    expect(partial.ageYears).toBe(34);
    expect(partial.name).toBe("Beta Two");
    expect(partial.contexts).toEqual(["pregnancy"]);

    const before = await db.auditLog.count({ where: { action: "patient.updated", organizationId: ORG_A } });
    const noop = await patients.updatePatient(A, { patientId: a2Id, name: "Beta Two", ageYears: 34 });
    expect(noop.name).toBe("Beta Two");
    const after = await db.auditLog.count({ where: { action: "patient.updated", organizationId: ORG_A } });
    expect(after).toBe(before);
  });

  test("refuses empty patches, invalid fields, non-clinical roles and foreign or missing patients", async () => {
    const before = await db.patient.findUnique({ where: { id: a1Id } });
    for (const input of [
      { patientId: a1Id },
      { patientId: a1Id, name: "" },
      { patientId: a1Id, name: "x".repeat(121) },
      { patientId: a1Id, ageYears: -1 },
      { patientId: a1Id, ageYears: 121 },
      { patientId: a1Id, ageYears: 2.5 },
      { patientId: a1Id, sex: "unknown" },
      { patientId: a1Id, contexts: "pregnancy" },
      { patientId: a1Id, contexts: ["not_a_context"] },
    ]) {
      const err = await patients.updatePatient(A, input).catch((e) => e);
      expect(err).toBeInstanceOf(patients.PatientError);
      expect(err.status).toBe(400);
    }
    const malformed = await patients.updatePatient(A, { patientId: "bad", name: "X" }).catch((e) => e);
    expect(malformed.status).toBe(400);
    const missing = await patients.updatePatient(A, {
      patientId: "aaaaaaaaaaaaaaaaaaaaaaaa",
      name: "X",
    }).catch((e) => e);
    expect(missing.status).toBe(404);
    const foreign = await patients.updatePatient(A, { patientId: b1Id, name: "Hijack" }).catch((e) => e);
    expect(foreign.status).toBe(404);
    const viewer = await patients.updatePatient(Viewer, { patientId: a1Id, name: "X" }).catch((e) => e);
    expect(viewer.status).toBe(403);
    const after = await db.patient.findUnique({ where: { id: a1Id } });
    expect(after?.name).toBe(before?.name);
    expect(after?.ageYears).toBe(before?.ageYears);
    expect(after?.sex).toBe(before?.sex);
    expect(after?.contexts).toBe(before?.contexts);
    const foreignRow = await db.patient.findUnique({ where: { id: b1Id } });
    expect(foreignRow?.name).toBe("Gamma");
  });

  test("PATCH /api/patients answers with an envelope after the gate (dev-open owner)", async () => {
    const { PATCH } = await import("@/app/api/patients/route");
    const res = await PATCH(
      new Request("http://localhost/api/patients", {
        method: "PATCH",
        body: "{}",
        headers: { "content-type": "application/json" },
      }) as never,
    );
    expect(res.status).toBe(400);
  });
});
