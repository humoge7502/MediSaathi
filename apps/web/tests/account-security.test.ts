/**
 * Account password security: self-service change + admin-issued one-time
 * password reset tokens. Drives the real service against a temporary Prisma
 * SQLite database and pins the security properties:
 *  - authenticated only, current-password check, shared password policy;
 *  - change/reset revoke sessions and never log tokens/passwords;
 *  - admin-only issuance, owner-only for owners, org-scoped;
 *  - hashed tokens, 30-minute expiry, single use, reissue revokes the old one.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-account-security-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(30_000);

const { db } = await import("@/lib/db");
const acct = await import("@/lib/account-security");
const { hashPassword, verifyPassword } = await import("@/lib/password");
const { createSession, principalFromToken } = await import("@/lib/session");
type Principal = import("@/lib/session").Principal;

const ORG_A = "org_account_security_a";
const ORG_B = "org_account_security_b";
const PASSWORD = "account security password 2026";
const NEW_PASSWORD = "account security new password 2026";
const NEW_PASSWORD_2 = "account security newer password 2026";

let A: Principal;
let O: Principal;
let Clin: Principal;
let B: Principal;
let changeUserId = "";
let viewerId = "";
let viewerBId = "";
let ownerId = "";

async function cleanup() {
  for (const orgId of [ORG_A, ORG_B]) {
    const users = await db.user.findMany({ where: { organizationId: orgId }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await db.passwordResetToken.deleteMany({ where: { userId: { in: ids } } });
    await db.session.deleteMany({ where: { userId: { in: ids } } });
    await db.auditLog.deleteMany({ where: { organizationId: orgId } });
    await db.user.deleteMany({ where: { organizationId: orgId } });
    await db.organization.deleteMany({ where: { id: orgId } });
  }
}

async function mkUser(organizationId: string, email: string, role: string, passwordHash: string) {
  return db.user.create({
    data: { organizationId, email, passwordHash, role },
    select: { id: true, email: true },
  });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Account security A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Account security B" } });
  const PASSWORD_HASH = await hashPassword(PASSWORD);

  const adminA = await mkUser(ORG_A, "acct.admin.a@example.invalid", "admin", PASSWORD_HASH);
  const ownerA = await mkUser(ORG_A, "acct.owner.a@example.invalid", "owner", PASSWORD_HASH);
  const clinicianA = await mkUser(ORG_A, "acct.clinician.a@example.invalid", "clinician", PASSWORD_HASH);
  const viewerA = await mkUser(ORG_A, "acct.viewer.a@example.invalid", "viewer", PASSWORD_HASH);
  const changeUser = await mkUser(ORG_A, "acct.change.a@example.invalid", "caregiver", PASSWORD_HASH);
  const adminB = await mkUser(ORG_B, "acct.admin.b@example.invalid", "admin", PASSWORD_HASH);
  const viewerB = await mkUser(ORG_B, "acct.viewer.b@example.invalid", "viewer", PASSWORD_HASH);

  A = { organizationId: ORG_A, userId: adminA.id, role: "admin", authenticated: true };
  O = { organizationId: ORG_A, userId: ownerA.id, role: "owner", authenticated: true };
  Clin = { organizationId: ORG_A, userId: clinicianA.id, role: "clinician", authenticated: true };
  B = { organizationId: ORG_B, userId: adminB.id, role: "admin", authenticated: true };
  changeUserId = changeUser.id;
  viewerId = viewerA.id;
  viewerBId = viewerB.id;
  ownerId = ownerA.id;
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("changePassword", () => {
  test("requires an authenticated account", async () => {
    const anonymous: Principal = { organizationId: ORG_A, userId: null, role: "owner", authenticated: false };
    const err = await acct
      .changePassword(anonymous, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
      .catch((e) => e);
    expect(err).toBeInstanceOf(acct.AccountSecurityError);
    expect(err.status).toBe(401);
  });

  test("refuses a wrong current password, weak/email/repeated new passwords, and leaves sessions alive", async () => {
    const p: Principal = { organizationId: ORG_A, userId: changeUserId, role: "caregiver", authenticated: true };
    const live = await createSession(changeUserId);
    const wrong = await acct
      .changePassword(p, { currentPassword: "wrong-current-password", newPassword: NEW_PASSWORD })
      .catch((e) => e);
    expect(wrong).toBeInstanceOf(acct.AccountSecurityError);
    expect(wrong.status).toBe(400);
    for (const bad of ["short", "acct.change.a@example.invalid", PASSWORD]) {
      const err = await acct.changePassword(p, { currentPassword: PASSWORD, newPassword: bad }).catch((e) => e);
      expect(err).toBeInstanceOf(acct.AccountSecurityError);
      expect(err.status).toBe(400);
    }
    expect(await principalFromToken(live.token)).not.toBeNull();
  });

  test("success updates the hash, revokes every session, and audits without secrets", async () => {
    const p: Principal = { organizationId: ORG_A, userId: changeUserId, role: "caregiver", authenticated: true };
    const first = await createSession(changeUserId);
    const second = await createSession(changeUserId);
    await acct.changePassword(p, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    const row = await db.user.findUnique({ where: { id: changeUserId } });
    expect(await verifyPassword(PASSWORD, row!.passwordHash)).toBe(false);
    expect(await verifyPassword(NEW_PASSWORD, row!.passwordHash)).toBe(true);
    expect(await principalFromToken(first.token)).toBeNull();
    expect(await principalFromToken(second.token)).toBeNull();

    const auditRow = await db.auditLog.findFirst({
      where: { action: "auth.password_changed", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow?.actorId).toBe(changeUserId);
    expect(auditRow?.metaJson).not.toContain(NEW_PASSWORD);
    expect(auditRow?.metaJson).not.toContain(PASSWORD);
  });
});

describe("issuePasswordReset", () => {
  test("admin issues a hashed, 30-minute token; existing sessions are revoked; raw token is not stored or audited", async () => {
    const live = await createSession(viewerId);
    const result = await acct.issuePasswordReset(A, { email: "ACCT.VIEWER.A@example.invalid" });
    expect(result.token.length).toBeGreaterThanOrEqual(32);
    const row = await db.passwordResetToken.findUnique({ where: { id: result.reset.id } });
    expect(row).not.toBeNull();
    expect(row!.userId).toBe(viewerId);
    expect(row!.tokenHash).toBe(acct.hashResetToken(result.token));
    expect(row!.tokenHash).not.toBe(result.token);
    expect(JSON.stringify(row)).not.toContain(result.token);
    const ttl = row!.expiresAt.getTime() - row!.createdAt.getTime();
    // expiresAt is computed before the insert, while createdAt is stamped by
    // SQLite during it; a few milliseconds of ordering difference is expected.
    expect(ttl).toBeGreaterThan(acct.PASSWORD_RESET_TTL_MS - 1_000);
    expect(ttl).toBeLessThanOrEqual(acct.PASSWORD_RESET_TTL_MS);
    expect(await principalFromToken(live.token)).toBeNull();

    const auditRow = await db.auditLog.findFirst({
      where: { action: "auth.password_reset_issued", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow?.actorId).toBe(A.userId);
    expect(auditRow?.metaJson).not.toContain(result.token);
  });

  test("non-admin cannot issue, admin cannot reset an owner, owner can, and cross-org targets are 404", async () => {
    const nonAdmin = await acct.issuePasswordReset(Clin, { email: "acct.viewer.a@example.invalid" }).catch((e) => e);
    expect(nonAdmin).toBeInstanceOf(acct.AccountSecurityError);
    expect(nonAdmin.status).toBe(403);
    const adminOnOwner = await acct.issuePasswordReset(A, { email: "acct.owner.a@example.invalid" }).catch((e) => e);
    expect(adminOnOwner).toBeInstanceOf(acct.AccountSecurityError);
    expect(adminOnOwner.status).toBe(403);
    const ownerOnOwner = await acct.issuePasswordReset(O, { email: "acct.owner.a@example.invalid" });
    expect(ownerOnOwner.reset.userId).toBe(ownerId);
    const crossOrg = await acct.issuePasswordReset(A, { email: "acct.viewer.b@example.invalid" }).catch((e) => e);
    expect(crossOrg).toBeInstanceOf(acct.AccountSecurityError);
    expect(crossOrg.status).toBe(404);
    const unknown = await acct.issuePasswordReset(A, { email: "does.not.exist@example.invalid" }).catch((e) => e);
    expect(unknown).toBeInstanceOf(acct.AccountSecurityError);
    expect(unknown.status).toBe(404);
    const invalid = await acct.issuePasswordReset(A, { email: "not-an-email" }).catch((e) => e);
    expect(invalid).toBeInstanceOf(acct.AccountSecurityError);
    expect(invalid.status).toBe(400);
  });

  test("re-issuing revokes the older pending token", async () => {
    const first = await acct.issuePasswordReset(A, { email: "acct.viewer.a@example.invalid" });
    const second = await acct.issuePasswordReset(A, { email: "acct.viewer.a@example.invalid" });
    const firstRow = await db.passwordResetToken.findUnique({ where: { id: first.reset.id } });
    expect(firstRow!.revokedAt).not.toBeNull();
    const old = await acct.acceptPasswordReset({ token: first.token, password: NEW_PASSWORD_2 }).catch((e) => e);
    expect(old).toBeInstanceOf(acct.AccountSecurityError);
    expect(old.status).toBe(400);
    expect(second.token).not.toBe(first.token);
  });
});

describe("acceptPasswordReset", () => {
  test("weak/email/same password leaves the token unused; a valid password changes the hash, revokes sessions, audits", async () => {
    const issued = await acct.issuePasswordReset(A, { email: "acct.viewer.a@example.invalid" });
    for (const bad of ["short", "acct.viewer.a@example.invalid", PASSWORD]) {
      const err = await acct
        .acceptPasswordReset({ token: issued.token, password: bad })
        .catch((e) => e);
      expect(err).toBeInstanceOf(acct.AccountSecurityError);
      expect(err.status).toBe(400);
    }
    const before = await db.passwordResetToken.findUnique({ where: { id: issued.reset.id } });
    expect(before!.usedAt).toBeNull();

    const live = await createSession(viewerId);
    const accepted = await acct.acceptPasswordReset({ token: issued.token, password: NEW_PASSWORD });
    expect(accepted.userId).toBe(viewerId);
    const row = await db.user.findUnique({ where: { id: viewerId } });
    expect(await verifyPassword(PASSWORD, row!.passwordHash)).toBe(false);
    expect(await verifyPassword(NEW_PASSWORD, row!.passwordHash)).toBe(true);
    expect(await principalFromToken(live.token)).toBeNull();
    const used = await db.passwordResetToken.findUnique({ where: { id: issued.reset.id } });
    expect(used!.usedAt).not.toBeNull();

    const auditRow = await db.auditLog.findFirst({
      where: { action: "auth.password_reset_completed", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow?.actorId).toBe(viewerId);
    expect(auditRow?.metaJson).not.toContain(issued.token);

    const replay = await acct.acceptPasswordReset({ token: issued.token, password: NEW_PASSWORD_2 }).catch((e) => e);
    expect(replay).toBeInstanceOf(acct.AccountSecurityError);
    expect(replay.status).toBe(409);
  });

  test("expired, revoked, unknown and malformed tokens are refused generically", async () => {
    const issued = await acct.issuePasswordReset(A, { email: "acct.viewer.a@example.invalid" });
    await db.passwordResetToken.update({
      where: { id: issued.reset.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expired = await acct.acceptPasswordReset({ token: issued.token, password: NEW_PASSWORD_2 }).catch((e) => e);
    expect(expired).toBeInstanceOf(acct.AccountSecurityError);
    expect(expired.status).toBe(400);
    for (const token of ["unknown-token", "x".repeat(40), "short", 42, null]) {
      const err = await acct.acceptPasswordReset({ token, password: NEW_PASSWORD_2 }).catch((e) => e);
      expect(err).toBeInstanceOf(acct.AccountSecurityError);
      expect(err.status).toBe(400);
    }
  });

  test("a reset for another organisation's user cannot be issued through the wrong admin", async () => {
    const err = await acct.issuePasswordReset(B, { email: "acct.viewer.a@example.invalid" }).catch((e) => e);
    expect(err).toBeInstanceOf(acct.AccountSecurityError);
    expect(err.status).toBe(404);
    expect(await db.passwordResetToken.count({ where: { userId: viewerBId } })).toBe(0);
  });
});

describe("route wiring", () => {
  const jsonReq = (url: string, body: unknown) =>
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  test("public reset route validates input and account route fails closed without a real account", async () => {
    const resetRoute = await import("@/app/api/auth/reset-password/route");
    const accountRoute = await import("@/app/api/account/password/route");
    const staffRoute = await import("@/app/api/staff/password-resets/route");
    const badReset = await resetRoute.POST(jsonReq("http://localhost/api/auth/reset-password", {}));
    expect(badReset.status).toBe(400);
    const noAccount = await accountRoute.POST(
      jsonReq("http://localhost/api/account/password", {
        currentPassword: PASSWORD,
        newPassword: NEW_PASSWORD_2,
      }),
    );
    expect(noAccount.status).toBe(401);
    const noAdminAccount = await staffRoute.POST(
      jsonReq("http://localhost/api/staff/password-resets", { email: "acct.viewer.a@example.invalid" }),
    );
    expect(noAdminAccount.status).toBe(401);
  });
});
