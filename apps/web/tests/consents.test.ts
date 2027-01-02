/**
 * Consent record register (P5-16).
 *
 * Pins: append-only records scoped to the caller's organisation; the newest
 * record per type is the current state; withdrawals are new rows, never
 * updates; `enforced` is always false; audit carries ids/type/status and never
 * the free-text note; foreign/missing patients are one 404; viewers are refused
 * 403; invalid fields are 400 with nothing written; thin routes answer 400.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-consents-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const consents = await import("@/lib/consents");

type Principal = import("@/lib/session").Principal;
function principal(userId: string, role: Principal["role"], organizationId: string): Principal {
  return { authenticated: true, userId, role, organizationId };
}

const ORG_A = "org_consent_a";
const ORG_B = "org_consent_b";

let clinicianA: { id: string };
let viewerA: { id: string };
let clinicianB: { id: string };
let patientA: { id: string };
let patientB: { id: string };
let R: Principal;
let V: Principal;
let FR: Principal;

async function cleanup() {
  await db.consentRecord.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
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
  await db.organization.create({ data: { id: ORG_A, name: "Consent org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Consent org B" } });
  clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "consent.clinician.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  viewerA = await db.user.create({
    data: { organizationId: ORG_A, email: "consent.viewer.a@example.invalid", passwordHash: "x", role: "viewer" },
    select: { id: true },
  });
  clinicianB = await db.user.create({
    data: { organizationId: ORG_B, email: "consent.clinician.b@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  patientA = await db.patient.create({
    data: { organizationId: ORG_A, name: "Consent patient A", ageYears: 44, sex: "female", contexts: "" },
    select: { id: true },
  });
  patientB = await db.patient.create({
    data: { organizationId: ORG_B, name: "Consent patient B", ageYears: 51, sex: "male", contexts: "" },
    select: { id: true },
  });
  R = principal(clinicianA.id, "clinician", ORG_A);
  V = principal(viewerA.id, "viewer", ORG_A);
  FR = principal(clinicianB.id, "clinician", ORG_B);
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("consent records", () => {
  test("records a decision, attributes it, and audits ids/type/status without the note", async () => {
    const { consent } = await consents.recordConsent(R, {
      patientId: patientA.id,
      type: "care_management",
      status: "granted",
      policyVersion: "clinic-consent-v1",
      note: "  verbal, witnessed by staff  ",
    });
    expect(consent.type).toBe("care_management");
    expect(consent.status).toBe("granted");
    expect(consent.policyVersion).toBe("clinic-consent-v1");
    expect(consent.recordedById).toBe(clinicianA.id);
    expect(consent.recordedByRole).toBe("clinician");
    expect(consent.note).toBe("verbal, witnessed by staff");
    expect(consent.createdAt).toBeTruthy();

    const row = await db.consentRecord.findUnique({ where: { id: consent.id } });
    expect(row?.organizationId).toBe(ORG_A);
    expect(row?.patientId).toBe(patientA.id);

    const auditRow = await db.auditLog.findFirst({
      where: { action: "consent.recorded", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(auditRow?.actorId).toBe(clinicianA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      consentId: consent.id,
      patientId: patientA.id,
      type: "care_management",
      status: "granted",
    });
    expect(auditRow!.metaJson).not.toContain("witnessed");
  });

  test("append-only history: a later withdrawal becomes the current state; every type is summarised", async () => {
    await consents.recordConsent(R, {
      patientId: patientA.id,
      type: "care_management",
      status: "withdrawn",
      policyVersion: "clinic-consent-v2",
    });
    await consents.recordConsent(R, {
      patientId: patientA.id,
      type: "follow_up_contact",
      status: "granted",
      policyVersion: "clinic-consent-v2",
    });

    const result = await consents.listConsents(R, patientA.id);
    expect(result.enforced).toBe(false);
    expect(result.records).toHaveLength(3);
    // newest first
    expect(result.records[0].type).toBe("follow_up_contact");
    expect(result.records[1].status).toBe("withdrawn");

    const byType = Object.fromEntries(result.summary.map((s) => [s.type, s]));
    expect(byType.care_management.current).toBe("withdrawn");
    expect(byType.care_management.records).toBe(2);
    expect(byType.care_management.policyVersion).toBe("clinic-consent-v2");
    expect(byType.follow_up_contact.current).toBe("granted");
    expect(byType.follow_up_contact.records).toBe(1);
    expect(byType.caregiver_sharing.current).toBeNull();
    expect(byType.caregiver_sharing.records).toBe(0);

    // The row was never updated in place: two care_management records exist.
    const cm = await db.consentRecord.count({
      where: { patientId: patientA.id, type: "care_management" },
    });
    expect(cm).toBe(2);
  });

  test("summary is not derived from the 200-row page: an older type keeps its current state", async () => {
    const manyPatient = await db.patient.create({
      data: { organizationId: ORG_A, name: "Consent page patient", ageYears: 45, sex: "female", contexts: "" },
      select: { id: true },
    });
    const base = Date.now();
    await db.consentRecord.create({
      data: {
        organizationId: ORG_A, patientId: manyPatient.id, type: "care_management", status: "granted",
        policyVersion: "clinic-consent-v2", createdAt: new Date(base - 30 * 24 * 3600 * 1000),
      },
    });
    await db.consentRecord.createMany({
      data: Array.from({ length: 205 }, (_, i) => ({
        organizationId: ORG_A, patientId: manyPatient.id, type: "follow_up_contact", status: "granted",
        policyVersion: "clinic-consent-v2", createdAt: new Date(base - (205 - i) * 60 * 1000),
      })),
    });
    const result = await consents.listConsents(R, manyPatient.id);
    expect(result.records).toHaveLength(200);
    const byType = Object.fromEntries(result.summary.map((s) => [s.type, s]));
    // The care_management record is older than every page row yet is still the current state.
    expect(byType.care_management.current).toBe("granted");
    expect(byType.care_management.records).toBe(1);
    expect(byType.follow_up_contact.current).toBe("granted");
    expect(byType.follow_up_contact.records).toBe(205);
  });

  test("organisation scope: foreign patients are one 404, malformed ids 400, viewers 403", async () => {
    const foreign = await consents
      .recordConsent(R, {
        patientId: patientB.id,
        type: "care_management",
        status: "granted",
        policyVersion: "v1",
      })
      .catch((e) => e);
    expect(foreign).toBeInstanceOf(consents.ConsentError);
    expect(foreign.status).toBe(404);
    expect(foreign.message).toBe("Patient not found");
    expect(await consents.listConsents(R, patientB.id).catch((e) => e)).toMatchObject({ status: 404 });

    const malformed = await consents.listConsents(R, "bad").catch((e) => e);
    expect(malformed.status).toBe(400);
    const missing = await consents
      .listConsents(R, "aaaaaaaaaaaaaaaaaaaaaaaa")
      .catch((e) => e);
    expect(missing.status).toBe(404);

    const viewerWrite = await consents
      .recordConsent(V, {
        patientId: patientA.id,
        type: "care_management",
        status: "granted",
        policyVersion: "v1",
      })
      .catch((e) => e);
    expect(viewerWrite.status).toBe(403);
    const viewerRead = await consents.listConsents(V, patientA.id).catch((e) => e);
    expect(viewerRead.status).toBe(403);

    // Org B sees only its own (empty) history for its own patient.
    const bList = await consents.listConsents(FR, patientB.id);
    expect(bList.records).toHaveLength(0);
    expect(bList.summary.every((s) => s.current === null)).toBe(true);
  });

  test("invalid fields are refused 400 and write nothing", async () => {
    const before = await db.consentRecord.count({ where: { patientId: patientA.id } });
    const cases: Record<string, unknown>[] = [
      { type: "not_a_type", status: "granted", policyVersion: "v1" },
      { type: "care_management", status: "maybe", policyVersion: "v1" },
      { type: "care_management", status: "granted", policyVersion: "" },
      { type: "care_management", status: "granted", policyVersion: "x".repeat(61) },
      { type: "care_management", status: "granted", policyVersion: "bad\u0000v" },
      { type: "care_management", status: "granted", policyVersion: "v1", note: "y".repeat(281) },
      { type: "care_management", status: "granted", policyVersion: "v1", note: 42 },
      { type: "care_management", status: "granted", policyVersion: "v1", note: "bad\u0007note" },
    ];
    for (const c of cases) {
      const err = await consents
        .recordConsent(R, { patientId: patientA.id, ...c })
        .catch((e) => e);
      expect(err).toBeInstanceOf(consents.ConsentError);
      expect(err.status).toBe(400);
    }
    expect(await db.consentRecord.count({ where: { patientId: patientA.id } })).toBe(before);
  });

  test("thin routes: GET without patientId and POST with an empty body answer 400", async () => {
    const { GET, POST } = await import("@/app/api/consents/route");
    const get = await GET(new Request("http://localhost/api/consents") as never);
    expect(get.status).toBe(400);
    const post = await POST(
      new Request("http://localhost/api/consents", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }) as never,
    );
    expect(post.status).toBe(400);
  });
});
