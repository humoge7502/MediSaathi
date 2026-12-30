/**
 * Staff lifecycle management (Phase Five A/B) — role changes and activation.
 *
 * Pins the security properties of `src/lib/staff-management.ts` against a real
 * temp SQLite database: org scoping/no credential fields, admin + authenticated
 * capability, owner-only management of owner accounts, self/last-owner guards,
 * session revocation and disabled-account refusal at every entry point, audit
 * attribution, and reviewer-directory exclusion of disabled staff.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-staff-mgmt-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const staff = await import("@/lib/staff-management");
const { createSession, principalFromToken, hashToken } = await import("@/lib/session");
const { hashPassword } = await import("@/lib/password");
const { issuePasswordReset, acceptPasswordReset, AccountSecurityError } = await import("@/lib/account-security");
const { listAssignableReviewers } = await import("@/lib/queue-review");
const { POST: loginPOST } = await import("@/app/api/auth/login/route");
type Principal = import("@/lib/session").Principal;

const ORG_A = "org_staff_mgmt_a";
const ORG_B = "org_staff_mgmt_b";
const DUMMY_HASH = "scrypt$32768$8$1$AA==$AA==";
const PASSWORD = "staff lifecycle password 2026";
const DISABLE_EMAIL = "sm.disable@example.invalid";

let ownerA: { id: string; email: string };
let ownerA2: { id: string; email: string };
let adminA: { id: string; email: string };
let clinicianA: { id: string; email: string };
let roleTarget: { id: string; email: string };
let disableTarget: { id: string; email: string };
let adminB: { id: string; email: string };
let OA: Principal;
let OA2: Principal;
let AA: Principal;
let Clin: Principal;

async function cleanup() {
  for (const orgId of [ORG_A, ORG_B]) {
    const users = await db.user.findMany({ where: { organizationId: orgId }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await db.session.deleteMany({ where: { userId: { in: ids } } });
    await db.passwordResetToken.deleteMany({ where: { userId: { in: ids } } });
    await db.staffInvitation.deleteMany({ where: { organizationId: orgId } });
    await db.user.deleteMany({ where: { organizationId: orgId } });
    await db.organization.deleteMany({ where: { id: orgId } });
  }
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Staff clinic A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Staff clinic B" } });

  const realHash = await hashPassword(PASSWORD);
  const mk = async (organizationId: string, email: string, role: string, passwordHash = DUMMY_HASH) =>
    db.user.create({
      data: { organizationId, email, passwordHash, role },
      select: { id: true, email: true },
    });

  ownerA = await mk(ORG_A, "sm.owner.a@example.invalid", "owner");
  ownerA2 = await mk(ORG_A, "sm.owner.a2@example.invalid", "owner");
  adminA = await mk(ORG_A, "sm.admin.a@example.invalid", "admin");
  clinicianA = await mk(ORG_A, "sm.clinician.a@example.invalid", "clinician");
  roleTarget = await mk(ORG_A, "sm.role.target@example.invalid", "clinician");
  disableTarget = await mk(ORG_A, DISABLE_EMAIL, "clinician", realHash);
  adminB = await mk(ORG_B, "sm.admin.b@example.invalid", "admin");

  OA = { organizationId: ORG_A, userId: ownerA.id, role: "owner", authenticated: true };
  OA2 = { organizationId: ORG_A, userId: ownerA2.id, role: "owner", authenticated: true };
  AA = { organizationId: ORG_A, userId: adminA.id, role: "admin", authenticated: true };
  Clin = { organizationId: ORG_A, userId: clinicianA.id, role: "clinician", authenticated: true };
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("staff directory", () => {
  test("is org-scoped, flags self, and returns no credential fields", async () => {
    const rows = await staff.listOrgStaff(AA);
    expect(rows.some((r) => r.id === adminB.id)).toBe(false);
    expect(rows.find((r) => r.id === adminA.id)?.isSelf).toBe(true);
    expect(rows.find((r) => r.id === ownerA.id)?.isSelf).toBe(false);
    for (const row of rows) {
      // Branch assignment fields are additive (P5-1/P5-10); no credential
      // material may ever appear in the directory view.
      expect(Object.keys(row).sort()).toEqual([
        "branchId",
        "branchName",
        "disabledAt",
        "email",
        "id",
        "isSelf",
        "role",
      ]);
    }
    expect(JSON.stringify(rows)).not.toContain("passwordHash");
  });

  test("only admin roles can list or attempt mutations", async () => {
    for (const call of [
      staff.listOrgStaff(Clin),
      staff.changeStaffRole(Clin, { userId: roleTarget.id, role: "viewer" }),
      staff.setStaffDisabled(Clin, { userId: disableTarget.id, disabled: true }),
    ]) {
      const err = await call.catch((e) => e);
      expect(err).toBeInstanceOf(staff.StaffManagementError);
      expect(err.status).toBe(403);
    }
  });
});

describe("role changes", () => {
  test("admin changes a role, revokes the target's sessions, and writes attributed audit", async () => {
    const before = await createSession(roleTarget.id);
    const member = await staff.changeStaffRole(AA, { userId: roleTarget.id, role: "reviewer" });
    expect(member.role).toBe("reviewer");
    expect(member.isSelf).toBe(false);
    expect(await principalFromToken(before.token)).toBeNull();
    expect((await db.user.findUnique({ where: { id: roleTarget.id } }))?.role).toBe("reviewer");
    const row = await db.auditLog.findFirst({
      where: { action: "staff.role_changed", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(row?.actorId).toBe(adminA.id);
    expect(JSON.parse(row!.metaJson)).toMatchObject({
      targetUserId: roleTarget.id,
      oldRole: "clinician",
      newRole: "reviewer",
    });
  });

  test("invalid input, self-change, owner authority and foreign/missing targets are refused", async () => {
    const cases: { call: () => Promise<unknown>; status: number }[] = [
      { call: () => staff.changeStaffRole(AA, { userId: roleTarget.id, role: "superuser" }), status: 400 },
      { call: () => staff.changeStaffRole(AA, { userId: 42, role: "viewer" }), status: 400 },
      { call: () => staff.changeStaffRole(AA, { userId: adminA.id, role: "viewer" }), status: 409 },
      { call: () => staff.changeStaffRole(AA, { userId: ownerA2.id, role: "admin" }), status: 403 },
      { call: () => staff.changeStaffRole(AA, { userId: adminB.id, role: "viewer" }), status: 404 },
      { call: () => staff.changeStaffRole(AA, { userId: "not-a-real-user", role: "viewer" }), status: 404 },
      { call: () => staff.setStaffDisabled(AA, { userId: disableTarget.id, disabled: "yes" }), status: 400 },
      { call: () => staff.setStaffDisabled(AA, { userId: adminB.id, disabled: true }), status: 404 },
      { call: () => staff.setStaffDisabled(AA, { userId: "not-a-real-user", disabled: false }), status: 404 },
    ];
    for (const { call, status } of cases) {
      const err = await call().catch((e) => e);
      expect(err).toBeInstanceOf(staff.StaffManagementError);
      expect((err as { status: number }).status).toBe(status);
    }
  });

  test("mutations require an authenticated principal, not just the adminRole", async () => {
    const demo = { ...AA, authenticated: false, userId: null };
    for (const call of [
      staff.changeStaffRole(demo, { userId: roleTarget.id, role: "viewer" }),
      staff.setStaffDisabled(demo, { userId: disableTarget.id, disabled: true }),
    ]) {
      const err = await call.catch((e) => e);
      expect(err).toBeInstanceOf(staff.StaffManagementError);
      expect(err.status).toBe(401);
    }
  });
});

describe("deactivation and reactivation", () => {
  test("owner management, self guard, and last-owner invariant", async () => {
    const adminOwnerDisable = await staff
      .setStaffDisabled(AA, { userId: ownerA2.id, disabled: true })
      .catch((e) => e);
    expect(adminOwnerDisable).toBeInstanceOf(staff.StaffManagementError);
    expect(adminOwnerDisable.status).toBe(403);

    const selfDisable = await staff
      .setStaffDisabled(AA, { userId: adminA.id, disabled: true })
      .catch((e) => e);
    expect(selfDisable).toBeInstanceOf(staff.StaffManagementError);
    expect(selfDisable.status).toBe(409);

    const disabledOwner2 = await staff.setStaffDisabled(OA, { userId: ownerA2.id, disabled: true });
    expect(disabledOwner2.disabledAt).not.toBeNull();

    // OA2 is a stale principal from a session checked before it was disabled.
    // A concurrent request carrying it must not remove the only active owner.
    const lastRole = await staff
      .changeStaffRole(OA2, { userId: ownerA.id, role: "admin" })
      .catch((e) => e);
    expect(lastRole).toBeInstanceOf(staff.StaffManagementError);
    expect(lastRole.status).toBe(409);
    expect(lastRole.message).toContain("at least one active owner");

    const lastDisable = await staff
      .setStaffDisabled(OA2, { userId: ownerA.id, disabled: true })
      .catch((e) => e);
    expect(lastDisable).toBeInstanceOf(staff.StaffManagementError);
    expect(lastDisable.status).toBe(409);
    expect(lastDisable.message).toContain("at least one active owner");

    const restored = await staff.setStaffDisabled(OA, { userId: ownerA2.id, disabled: false });
    expect(restored.disabledAt).toBeNull();
  });

  test("deactivation revokes sessions and reset tokens, blocks login/direct assignment, and reactivation does not revive old sessions", async () => {
    const reset = await issuePasswordReset(AA, { email: DISABLE_EMAIL });
    const live = await createSession(disableTarget.id);
    expect(await principalFromToken(live.token)).not.toBeNull();

    const disabled = await staff.setStaffDisabled(AA, { userId: disableTarget.id, disabled: true });
    expect(disabled.disabledAt).not.toBeNull();
    expect(await principalFromToken(live.token)).toBeNull();

    // Simulate a row inserted by a race after deactivation: the session
    // resolver still refuses it, createSession refuses it, and reactivation
    // revokes it so it can never become valid later.
    const lateRaw = "late-session-token-for-a-disabled-account";
    await db.session.create({
      data: {
        userId: disableTarget.id,
        tokenHash: hashToken(lateRaw),
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    expect(await principalFromToken(lateRaw)).toBeNull();
    expect(await createSession(disableTarget.id).catch((e) => e)).toBeInstanceOf(Error);
    expect((await staff.setStaffDisabled(AA, { userId: disableTarget.id, disabled: true })).disabledAt).not.toBeNull();
    await expect(staff.setStaffDisabled(AA, { userId: disableTarget.id, disabled: true })).resolves.toMatchObject({
      disabledAt: disabled.disabledAt,
    });

    const login = await loginPOST(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: DISABLE_EMAIL, password: PASSWORD }),
      }),
    );
    expect(login.status).toBe(401);
    const failed = await db.auditLog.findFirst({
      where: { action: "auth.login_failed", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(failed?.actorId).toBeNull();
    expect(JSON.parse(failed!.metaJson)).toMatchObject({ email: DISABLE_EMAIL, reason: "account_disabled" });

    const issueAfter = await issuePasswordReset(AA, { email: DISABLE_EMAIL }).catch((e) => e);
    expect(issueAfter).toBeInstanceOf(AccountSecurityError);
    expect(issueAfter.status).toBe(409);
    const acceptBefore = await acceptPasswordReset({
      token: reset.token,
      password: "a new disabled account password 2026",
    }).catch((e) => e);
    expect(acceptBefore).toBeInstanceOf(AccountSecurityError);
    expect(acceptBefore.status).toBe(400);

    const reviewers = await listAssignableReviewers(AA);
    expect(reviewers.some((r) => r.id === disableTarget.id)).toBe(false);
    const roleWhileDisabled = await staff
      .changeStaffRole(AA, { userId: disableTarget.id, role: "reviewer" })
      .catch((e) => e);
    expect(roleWhileDisabled).toBeInstanceOf(staff.StaffManagementError);
    expect(roleWhileDisabled.status).toBe(409);

    const restored = await staff.setStaffDisabled(AA, { userId: disableTarget.id, disabled: false });
    expect(restored.disabledAt).toBeNull();
    expect(await principalFromToken(lateRaw)).toBeNull();
    const fresh = await createSession(disableTarget.id);
    expect(await principalFromToken(fresh.token)).not.toBeNull();
  });

  test("deactivation and reactivation are both audited with the actor and target", async () => {
    const deactivated = await db.auditLog.findFirst({
      where: { action: "staff.deactivated", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(deactivated?.actorId).toBe(adminA.id);
    expect(JSON.parse(deactivated!.metaJson)).toMatchObject({
      targetUserId: disableTarget.id,
      targetRole: "clinician",
    });
    const reactivated = await db.auditLog.findFirst({
      where: { action: "staff.reactivated", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(reactivated?.actorId).toBe(adminA.id);
    expect(JSON.parse(reactivated!.metaJson)).toMatchObject({
      targetUserId: disableTarget.id,
      targetRole: "clinician",
    });
  });
});
