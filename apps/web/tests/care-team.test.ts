/**
 * Per-patient care team (P5-18).
 *
 * Pins: assignment is organisation-scoped and validated like queue assignment
 * (same-org clinical_write, not disabled, one 422 for every refusal); listing
 * returns ids/roles only (no email); assign/remove are idempotent and audit
 * once on change; foreign/missing patients are one 404; viewers 403; thin
 * routes answer 400.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-care-team-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const care = await import("@/lib/care-team");

type Principal = import("@/lib/session").Principal;
function principal(userId: string, role: Principal["role"], organizationId: string): Principal {
  return { authenticated: true, userId, role, organizationId };
}

const ORG_A = "org_care_a";
const ORG_B = "org_care_b";

let clinicianA: { id: string };
let clinicianA2: { id: string };
let ownerA: { id: string };
let viewerA: { id: string };
let caregiverA: { id: string };
let disabledA: { id: string };
let clinicianB: { id: string };
let patientA: { id: string };
let patientB: { id: string };
let R: Principal;
let V: Principal;
let FR: Principal;

async function cleanup() {
  await db.patientCareAssignment.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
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
  await db.organization.create({ data: { id: ORG_A, name: "Care org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Care org B" } });
  clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "care.clin.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  clinicianA2 = await db.user.create({
    data: { organizationId: ORG_A, email: "care.clin.a2@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  ownerA = await db.user.create({
    data: { organizationId: ORG_A, email: "care.owner.a@example.invalid", passwordHash: "x", role: "owner" },
    select: { id: true },
  });
  viewerA = await db.user.create({
    data: { organizationId: ORG_A, email: "care.viewer.a@example.invalid", passwordHash: "x", role: "viewer" },
    select: { id: true },
  });
  caregiverA = await db.user.create({
    data: { organizationId: ORG_A, email: "care.caregiver.a@example.invalid", passwordHash: "x", role: "caregiver" },
    select: { id: true },
  });
  disabledA = await db.user.create({
    data: {
      organizationId: ORG_A,
      email: "care.disabled.a@example.invalid",
      passwordHash: "x",
      role: "clinician",
      disabledAt: new Date(),
    },
    select: { id: true },
  });
  clinicianB = await db.user.create({
    data: { organizationId: ORG_B, email: "care.clin.b@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  patientA = await db.patient.create({
    data: { organizationId: ORG_A, name: "Care patient A", ageYears: 60, sex: "female", contexts: "" },
    select: { id: true },
  });
  patientB = await db.patient.create({
    data: { organizationId: ORG_B, name: "Care patient B", ageYears: 58, sex: "male", contexts: "" },
    select: { id: true },
  });
  R = principal(clinicianA.id, "clinician", ORG_A);
  V = principal(viewerA.id, "viewer", ORG_A);
  FR = principal(clinicianB.id, "clinician", ORG_B);
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("per-patient care team", () => {
  test("assigns a same-organisation clinician, lists the team with roles, and audits once", async () => {
    const first = await care.setCareTeamMember(R, {
      patientId: patientA.id,
      userId: clinicianA2.id,
      assigned: true,
    });
    expect(first).toEqual({ patientId: patientA.id, userId: clinicianA2.id, assigned: true, changed: true });

    const row = await db.patientCareAssignment.findUnique({
      where: { patientId_userId: { patientId: patientA.id, userId: clinicianA2.id } },
    });
    expect(row?.organizationId).toBe(ORG_A);
    expect(row?.assignedById).toBe(clinicianA.id);

    const list = await care.listCareTeam(R, patientA.id);
    expect(list.count).toBe(1);
    expect(list.members[0]).toMatchObject({
      userId: clinicianA2.id,
      role: "clinician",
      assignedById: clinicianA.id,
      assignedByRole: "clinician",
    });
    expect(list.members[0].assignedAt).toBeTruthy();
    // No staff email in the view.
    expect(JSON.stringify(list)).not.toContain("@example.invalid");

    const audits = await db.auditLog.findMany({
      where: { action: "patient.care_assigned", organizationId: ORG_A },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0].actorId).toBe(clinicianA.id);
    expect(JSON.parse(audits[0].metaJson)).toEqual({ patientId: patientA.id, userId: clinicianA2.id });

    // Idempotent: re-assigning changes nothing and writes no second audit row.
    const again = await care.setCareTeamMember(R, {
      patientId: patientA.id,
      userId: clinicianA2.id,
      assigned: true,
    });
    expect(again).toEqual({ patientId: patientA.id, userId: clinicianA2.id, assigned: true, changed: false });
    expect(
      await db.auditLog.count({ where: { action: "patient.care_assigned", organizationId: ORG_A } }),
    ).toBe(1);
  });

  test("removes a member, audits once, and a repeat removal is a no-op", async () => {
    const removed = await care.setCareTeamMember(R, {
      patientId: patientA.id,
      userId: clinicianA2.id,
      assigned: false,
    });
    expect(removed).toEqual({ patientId: patientA.id, userId: clinicianA2.id, assigned: false, changed: true });
    expect((await care.listCareTeam(R, patientA.id)).count).toBe(0);

    const repeat = await care.setCareTeamMember(R, {
      patientId: patientA.id,
      userId: clinicianA2.id,
      assigned: false,
    });
    expect(repeat.changed).toBe(false);
    expect(
      await db.auditLog.count({ where: { action: "patient.care_removed", organizationId: ORG_A } }),
    ).toBe(1);
  });

  test("refuses non-clinical, foreign, disabled and unknown users with one 422; malformed input 400; foreign patient 404; viewer 403", async () => {
    const targets: unknown[] = [
      viewerA.id,
      caregiverA.id,
      clinicianB.id,
      disabledA.id,
      "no-such-user-id",
    ];
    for (const userId of targets) {
      const err = await care
        .setCareTeamMember(R, { patientId: patientA.id, userId, assigned: true })
        .catch((e) => e);
      expect(err).toBeInstanceOf(care.CareTeamError);
      expect(err.status).toBe(422);
    }
    for (const bad of [
      { patientId: patientA.id, userId: ownerA.id, assigned: "yes" },
      { patientId: patientA.id, userId: "", assigned: true },
      { patientId: patientA.id, userId: "x".repeat(65), assigned: true },
      { patientId: "bad", userId: ownerA.id, assigned: true },
    ]) {
      const err = await care.setCareTeamMember(R, bad as never).catch((e) => e);
      expect(err).toBeInstanceOf(care.CareTeamError);
      expect(err.status).toBe(400);
    }
    const foreign = await care
      .setCareTeamMember(R, { patientId: patientB.id, userId: ownerA.id, assigned: true })
      .catch((e) => e);
    expect(foreign.status).toBe(404);
    const foreignList = await care.listCareTeam(R, patientB.id).catch((e) => e);
    expect(foreignList.status).toBe(404);

    const viewerWrite = await care
      .setCareTeamMember(V, { patientId: patientA.id, userId: ownerA.id, assigned: true })
      .catch((e) => e);
    expect(viewerWrite.status).toBe(403);
    const viewerRead = await care.listCareTeam(V, patientA.id).catch((e) => e);
    expect(viewerRead.status).toBe(403);

    // Nothing was written by any refusal.
    expect((await care.listCareTeam(R, patientA.id)).count).toBe(0);
    expect((await care.listCareTeam(FR, patientB.id)).count).toBe(0);
  });

  test("thin routes: GET without patientId and POST with an empty body answer 400", async () => {
    const { GET, POST } = await import("@/app/api/patients/care-team/route");
    const get = await GET(new Request("http://localhost/api/patients/care-team") as never);
    expect(get.status).toBe(400);
    const post = await POST(
      new Request("http://localhost/api/patients/care-team", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }) as never,
    );
    expect(post.status).toBe(400);
  });
});
