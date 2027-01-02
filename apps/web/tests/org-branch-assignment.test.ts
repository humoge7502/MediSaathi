/**
 * Organisation branch assignment (P5-1 / P5-10).
 *
 * Pins: admin-only, authenticated-actor mutations; staff and patient assignment
 * scoped to the caller's organisation; a branch from another organisation is a
 * 404 (same text as a missing branch — no existence oracle); unassign via null;
 * idempotent re-assignment writes no audit row; audit carries ids only; branch
 * counts in the list reflect assignment.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-branch-assign-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const branches = await import("@/lib/org-branches");
type Principal = import("@/lib/session").Principal;

const ORG_A = "org_branch_assign_a";
const ORG_B = "org_branch_assign_b";
const DUMMY_HASH = "scrypt$32768$8$1$AA==$AA==";

let adminA: { id: string };
let ownerA: { id: string };
let clinicianA: { id: string };
let staffA2: { id: string };
let adminB: { id: string };
let staffB: { id: string };
let patientA: { id: string };
let patientA2: { id: string };
let patientB: { id: string };
let AA: Principal;
let OA: Principal;
let Clin: Principal;
let AB: Principal;
let branchA: { id: string };
let branchA2: { id: string };
let branchB: { id: string };

async function cleanup() {
  await db.user.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.patient.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.branch.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
}

async function errOf(p: Promise<unknown>): Promise<{ status: number; message: string }> {
  const err = await p.then(
    () => null,
    (e) => e,
  );
  expect(err).toBeInstanceOf(branches.OrgBranchError);
  return err as { status: number; message: string };
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Branch clinic A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Branch clinic B" } });
  const mk = async (organizationId: string, email: string, role: string) =>
    db.user.create({
      data: { organizationId, email, passwordHash: DUMMY_HASH, role },
      select: { id: true },
    });
  adminA = await mk(ORG_A, "branch.admin.a@example.invalid", "admin");
  ownerA = await mk(ORG_A, "branch.owner.a@example.invalid", "owner");
  clinicianA = await mk(ORG_A, "branch.clinician.a@example.invalid", "clinician");
  staffA2 = await mk(ORG_A, "branch.staff.a2@example.invalid", "reviewer");
  adminB = await mk(ORG_B, "branch.admin.b@example.invalid", "admin");
  staffB = await mk(ORG_B, "branch.staff.b@example.invalid", "clinician");
  patientA = await db.patient.create({
    data: { organizationId: ORG_A, name: "Branch Patient A" },
    select: { id: true },
  });
  patientA2 = await db.patient.create({
    data: { organizationId: ORG_A, name: "Branch Patient A2" },
    select: { id: true },
  });
  patientB = await db.patient.create({
    data: { organizationId: ORG_B, name: "Branch Patient B" },
    select: { id: true },
  });
  AA = { organizationId: ORG_A, userId: adminA.id, role: "admin", authenticated: true };
  OA = { organizationId: ORG_A, userId: ownerA.id, role: "owner", authenticated: true };
  Clin = { organizationId: ORG_A, userId: clinicianA.id, role: "clinician", authenticated: true };
  AB = { organizationId: ORG_B, userId: adminB.id, role: "admin", authenticated: true };
  branchA = await branches.createOrgBranch(AA, { name: "West wing" });
  branchA2 = await branches.createOrgBranch(AA, { name: "East wing" });
  branchB = await branches.createOrgBranch(AB, { name: "West wing" });
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("staff branch assignment", () => {
  test("admin assigns a staff member to a branch, unassigns, and both are audited", async () => {
    const res = await branches.assignStaffToBranch(AA, {
      userId: staffA2.id,
      branchId: branchA.id,
    });
    expect(res).toEqual({ targetId: staffA2.id, branchId: branchA.id });
    let row = await db.user.findUnique({ where: { id: staffA2.id }, select: { branchId: true } });
    expect(row?.branchId).toBe(branchA.id);

    const auditRow = await db.auditLog.findFirst({
      where: { action: "org.branch_staff_assigned", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(auditRow?.actorId).toBe(adminA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({ userId: staffA2.id, branchId: branchA.id });

    const cleared = await branches.assignStaffToBranch(OA, {
      userId: staffA2.id,
      branchId: null,
    });
    expect(cleared).toEqual({ targetId: staffA2.id, branchId: null });
    row = await db.user.findUnique({ where: { id: staffA2.id }, select: { branchId: true } });
    expect(row?.branchId).toBeNull();
    const unassigned = await db.auditLog.findFirst({
      where: { action: "org.branch_staff_unassigned", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(unassigned?.actorId).toBe(ownerA.id);
    expect(JSON.parse(unassigned!.metaJson)).toEqual({ userId: staffA2.id, branchId: null });
  });

  test("re-assigning the same branch is a no-op with no new audit row", async () => {
    await branches.assignStaffToBranch(AA, { userId: staffA2.id, branchId: branchA.id });
    const before = await db.auditLog.count({ where: { action: "org.branch_staff_assigned" } });
    const again = await branches.assignStaffToBranch(AA, { userId: staffA2.id, branchId: branchA.id });
    expect(again).toEqual({ targetId: staffA2.id, branchId: branchA.id });
    const after = await db.auditLog.count({ where: { action: "org.branch_staff_assigned" } });
    expect(after).toBe(before);
  });

  test("staff assignment is organisation-scoped: foreign user or foreign branch is one 404", async () => {
    const foreignUser = await errOf(
      branches.assignStaffToBranch(AA, { userId: staffB.id, branchId: branchA.id }),
    );
    expect(foreignUser.status).toBe(404);
    const foreignBranch = await errOf(
      branches.assignStaffToBranch(AA, { userId: staffA2.id, branchId: branchB.id }),
    );
    expect(foreignBranch.status).toBe(404);
    // Same status AND same message: no existence oracle.
    expect(foreignUser.message).toBe(foreignBranch.message);
    const missingBranch = await errOf(
      branches.assignStaffToBranch(AA, { userId: staffA2.id, branchId: "branch-does-not-exist" }),
    );
    expect(missingBranch.status).toBe(404);
    expect(missingBranch.message).toBe(foreignBranch.message);
    // The foreign user was not modified by the refused call.
    const untouched = await db.user.findUnique({ where: { id: staffB.id }, select: { branchId: true } });
    expect(untouched?.branchId).toBeNull();
  });

  test("non-admins, dev-open anonymous principals and malformed ids are refused", async () => {
    expect((await errOf(branches.assignStaffToBranch(Clin, { userId: staffA2.id, branchId: branchA.id }))).status).toBe(403);
    const demoOwner = { ...OA, authenticated: false, userId: null };
    expect((await errOf(branches.assignStaffToBranch(demoOwner, { userId: staffA2.id, branchId: branchA.id }))).status).toBe(401);
    for (const input of [
      { userId: "", branchId: branchA.id },
      { userId: undefined, branchId: branchA.id },
      { userId: "x".repeat(65), branchId: branchA.id },
      { userId: staffA2.id, branchId: "" as unknown },
      { userId: staffA2.id, branchId: 42 as unknown },
      { userId: staffA2.id, branchId: "y".repeat(65) },
    ]) {
      const err = await errOf(branches.assignStaffToBranch(AA, input));
      expect(err.status).toBe(400);
    }
    const missingOrg: Principal = {
      organizationId: "missing-org-id",
      userId: adminA.id,
      role: "admin",
      authenticated: true,
    };
    expect((await errOf(branches.assignStaffToBranch(missingOrg, { userId: staffA2.id, branchId: branchA.id }))).status).toBe(404);
  });
});

describe("patient branch assignment and branch counts", () => {
  test("admin assigns and unassigns a patient with audit, and the branch list counts reflect it", async () => {
    const res = await branches.assignPatientToBranch(AA, {
      patientId: patientA.id,
      branchId: branchA2.id,
    });
    expect(res).toEqual({ targetId: patientA.id, branchId: branchA2.id });
    const auditRow = await db.auditLog.findFirst({
      where: { action: "org.branch_patient_assigned", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(auditRow?.actorId).toBe(adminA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      patientId: patientA.id,
      branchId: branchA2.id,
    });

    // staffA2 is assigned to branchA from the previous describe block.
    const list = await branches.listOrgBranches(AA);
    const west = list.find((b) => b.id === branchA.id)!;
    const east = list.find((b) => b.id === branchA2.id)!;
    expect(west.staffCount).toBe(1);
    expect(west.patientCount).toBe(0);
    expect(east.staffCount).toBe(0);
    expect(east.patientCount).toBe(1);
    // The other organisation's "West wing" is untouched.
    const otherList = await branches.listOrgBranches(AB);
    expect(otherList.find((b) => b.id === branchB.id)!.staffCount).toBe(0);
    expect(otherList.find((b) => b.id === branchB.id)!.patientCount).toBe(0);

    const cleared = await branches.assignPatientToBranch(AA, {
      patientId: patientA.id,
      branchId: null,
    });
    expect(cleared).toEqual({ targetId: patientA.id, branchId: null });
    const unassigned = await db.auditLog.findFirst({
      where: { action: "org.branch_patient_unassigned", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(unassigned?.actorId).toBe(adminA.id);
  });

  test("patient assignment is organisation-scoped and role-gated", async () => {
    const foreignPatient = await errOf(
      branches.assignPatientToBranch(AA, { patientId: patientB.id, branchId: branchA.id }),
    );
    expect(foreignPatient.status).toBe(404);
    const foreignBranch = await errOf(
      branches.assignPatientToBranch(AA, { patientId: patientA2.id, branchId: branchB.id }),
    );
    expect(foreignBranch.status).toBe(404);
    expect(foreignPatient.message).toBe(foreignBranch.message);
    expect((await errOf(branches.assignPatientToBranch(Clin, { patientId: patientA2.id, branchId: branchA.id }))).status).toBe(403);
    const demoOwner = { ...OA, authenticated: false, userId: null };
    expect((await errOf(branches.assignPatientToBranch(demoOwner, { patientId: patientA2.id, branchId: branchA.id }))).status).toBe(401);
    expect((await errOf(branches.assignPatientToBranch(AA, { patientId: "", branchId: branchA.id }))).status).toBe(400);
    const row = await db.patient.findUnique({ where: { id: patientB.id }, select: { branchId: true } });
    expect(row?.branchId).toBeNull();
  });
});
