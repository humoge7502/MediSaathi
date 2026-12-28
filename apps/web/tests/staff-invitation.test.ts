/**
 * Staff invitations (Phase Five A/B) — tests for the invite + accept flow.
 *
 * Pins the security properties: raw token returned once and never stored;
 * admin-only create/list/revoke; owner-invite restriction; org-scoped listing
 * and revocation (foreign ids are 404, not forbidden); single-use acceptance
 * that creates the user in the inviting organisation and mints a working
 * session; expiry and revocation; password policy; audit attribution.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-staff-invite-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const inv = await import("@/lib/staff-invitation");
const { principalFromToken } = await import("@/lib/session");
type Principal = import("@/lib/session").Principal;

const ORG_A = "org_invite_a";
const ORG_B = "org_invite_b";
const PASSWORD = "invitation flow password 2026";

let adminA: { id: string };
let ownerA: { id: string };
let clinicianA: { id: string };
let adminB: { id: string };
let existingA: { id: string };
let A: Principal;
let O: Principal;
let Clin: Principal;
let B: Principal;

async function cleanup() {
  for (const orgId of [ORG_A, ORG_B]) {
    const users = await db.user.findMany({ where: { organizationId: orgId }, select: { id: true } });
    await db.session.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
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
  await db.organization.create({ data: { id: ORG_A, name: "Invite clinic A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Invite clinic B" } });

  const mk = async (organizationId: string, email: string, role: string) =>
    db.user.create({
      data: { organizationId, email, passwordHash: "scrypt$32768$8$1$AA==$AA==", role },
      select: { id: true },
    });
  adminA = await mk(ORG_A, "inv.admin.a@example.invalid", "admin");
  ownerA = await mk(ORG_A, "inv.owner.a@example.invalid", "owner");
  clinicianA = await mk(ORG_A, "inv.clinician.a@example.invalid", "clinician");
  existingA = await mk(ORG_A, "inv.existing.a@example.invalid", "viewer");
  adminB = await mk(ORG_B, "inv.admin.b@example.invalid", "admin");

  A = { organizationId: ORG_A, userId: adminA.id, role: "admin", authenticated: true };
  O = { organizationId: ORG_A, userId: ownerA.id, role: "owner", authenticated: true };
  Clin = { organizationId: ORG_A, userId: clinicianA.id, role: "clinician", authenticated: true };
  B = { organizationId: ORG_B, userId: adminB.id, role: "admin", authenticated: true };
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("creating invitations", () => {
  test("an admin creates one; the raw token is returned once and only its hash is stored", async () => {
    const { invitation, token } = await inv.createStaffInvitation(A, {
      email: "New.Clinician@Example.Invalid",
      role: "clinician",
    });
    expect(invitation.status).toBe("pending");
    expect(invitation.email).toBe("new.clinician@example.invalid");
    expect(token.length).toBeGreaterThanOrEqual(32);
    const row = await db.staffInvitation.findUnique({ where: { id: invitation.id } });
    expect(row).not.toBeNull();
    expect(row!.tokenHash).toBe(inv.hashInvitationToken(token));
    expect(row!.tokenHash).not.toBe(token);
    expect(JSON.stringify(row)).not.toContain(token);
    // audit row attributed to the inviting admin
    const auditRow = await db.auditLog.findFirst({
      where: { action: "staff.invitation.created", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow).not.toBeNull();
    expect(auditRow!.actorId).toBe(adminA.id);
    expect(JSON.parse(auditRow!.metaJson)).toMatchObject({ invitationId: invitation.id, role: "clinician" });
  });

  test("only an owner may invite another owner; an admin may invite admin", async () => {
    const denied = await inv.createStaffInvitation(A, { email: "second.owner@example.invalid", role: "owner" }).catch((e) => e);
    expect(denied).toBeInstanceOf(inv.StaffInvitationError);
    expect(denied.status).toBe(403);
    const allowed = await inv.createStaffInvitation(O, { email: "second.owner@example.invalid", role: "owner" });
    expect(allowed.invitation.role).toBe("owner");
    const adminInvite = await inv.createStaffInvitation(A, { email: "another.admin@example.invalid", role: "admin" });
    expect(adminInvite.invitation.role).toBe("admin");
  });

  test("a clinician (non-admin) cannot create, list or revoke", async () => {
    for (const call of [
      inv.createStaffInvitation(Clin, { email: "x@example.invalid", role: "viewer" }),
      inv.listStaffInvitations(Clin),
      inv.revokeStaffInvitation(Clin, "whatever"),
    ]) {
      const err = await call.catch((e) => e);
      expect(err).toBeInstanceOf(inv.StaffInvitationError);
      expect(err.status).toBe(403);
    }
  });

  test("invalid email or role is a 400", async () => {
    for (const input of [
      { email: "not-an-email", role: "clinician" },
      { email: "", role: "clinician" },
      { email: "ok@example.invalid", role: "superuser" },
      { email: 42, role: "clinician" },
    ]) {
      const err = await inv.createStaffInvitation(A, input).catch((e) => e);
      expect(err).toBeInstanceOf(inv.StaffInvitationError);
      expect(err.status).toBe(400);
    }
  });

  test("an email that is already a user cannot be invited (409)", async () => {
    const err = await inv.createStaffInvitation(A, {
      email: "inv.existing.a@example.invalid",
      role: "clinician",
    }).catch((e) => e);
    expect(err).toBeInstanceOf(inv.StaffInvitationError);
    expect(err.status).toBe(409);
  });

  test("re-inviting the same email revokes the older pending token", async () => {
    const first = await inv.createStaffInvitation(A, { email: "rotate@example.invalid", role: "viewer" });
    const second = await inv.createStaffInvitation(A, { email: "rotate@example.invalid", role: "viewer" });
    const firstRow = await db.staffInvitation.findUnique({ where: { id: first.invitation.id } });
    expect(firstRow!.revokedAt).not.toBeNull();
    const old = await inv.acceptStaffInvitation({ token: first.token, password: PASSWORD }).catch((e) => e);
    expect(old).toBeInstanceOf(inv.StaffInvitationError);
    expect(old.status).toBe(400);
    // the newest token is still usable (accepting it is covered below; here just prove status)
    const secondRow = await db.staffInvitation.findUnique({ where: { id: second.invitation.id } });
    expect(secondRow!.revokedAt).toBeNull();
    expect(secondRow!.acceptedAt).toBeNull();
  });
});

describe("listing and revoking (organisation scoped)", () => {
  test("list is scoped to the caller's organisation and never exposes tokens", async () => {
    const listA = await inv.listStaffInvitations(A);
    const listB = await inv.listStaffInvitations(B);
    expect(listA.length).toBeGreaterThan(0);
    expect(listB).toEqual([]);
    expect(listA.some((i) => i.email === "new.clinician@example.invalid")).toBe(true);
    const json = JSON.stringify(listA);
    expect(json).not.toContain("tokenHash");
    expect(json).not.toContain("token");
  });

  test("revoke works for own org and answers 404 for another org's id", async () => {
    const created = await inv.createStaffInvitation(A, { email: "revoke.me@example.invalid", role: "viewer" });
    const foreign = await inv.revokeStaffInvitation(B, created.invitation.id).catch((e) => e);
    expect(foreign).toBeInstanceOf(inv.StaffInvitationError);
    expect(foreign.status).toBe(404);
    const revoked = await inv.revokeStaffInvitation(A, created.invitation.id);
    expect(revoked.status).toBe("revoked");
    expect(revoked.revokedAt).not.toBeNull();
    // revoking again is idempotent
    expect((await inv.revokeStaffInvitation(A, created.invitation.id)).status).toBe("revoked");
    // a revoked token cannot be accepted
    const accepted = await inv.acceptStaffInvitation({ token: created.token, password: PASSWORD }).catch((e) => e);
    expect(accepted).toBeInstanceOf(inv.StaffInvitationError);
    expect(accepted.status).toBe(400);
  });

  test("invalid revoke input is a 400", async () => {
    const err = await inv.revokeStaffInvitation(A, "").catch((e) => e);
    expect(err).toBeInstanceOf(inv.StaffInvitationError);
    expect(err.status).toBe(400);
  });
});

describe("accepting an invitation", () => {
  let token: string;
  let invitationId: string;
  let acceptedUserId = "";

  test("a valid token + strong password creates the user in the inviting org and mints a working session", async () => {
    const created = await inv.createStaffInvitation(A, { email: "accepted@example.invalid", role: "reviewer" });
    token = created.token;
    invitationId = created.invitation.id;
    const result = await inv.acceptStaffInvitation({ token, password: PASSWORD });
    acceptedUserId = result.user.id;
    expect(result.user.email).toBe("accepted@example.invalid");
    expect(result.user.role).toBe("reviewer");
    expect(result.organizationId).toBe(ORG_A);

    const user = await db.user.findUnique({ where: { id: result.user.id } });
    expect(user!.organizationId).toBe(ORG_A);
    expect(user!.passwordHash).not.toContain(PASSWORD);
    expect(user!.passwordHash.startsWith("scrypt$")).toBe(true);

    const row = await db.staffInvitation.findUnique({ where: { id: invitationId } });
    expect(row!.acceptedAt).not.toBeNull();

    const principal = await principalFromToken(result.token);
    expect(principal).not.toBeNull();
    expect(principal!.userId).toBe(acceptedUserId);
    expect(principal!.organizationId).toBe(ORG_A);
    expect(principal!.role).toBe("reviewer");
    expect(principal!.authenticated).toBe(true);

    const auditRow = await db.auditLog.findFirst({
      where: { action: "staff.invitation.accepted", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow!.actorId).toBe(acceptedUserId);
  });

  test("the token is single-use (second acceptance is 409)", async () => {
    const again = await inv.acceptStaffInvitation({ token, password: PASSWORD }).catch((e) => e);
    expect(again).toBeInstanceOf(inv.StaffInvitationError);
    expect(again.status).toBe(409);
  });

  test("list shows the invitation as accepted", async () => {
    const list = await inv.listStaffInvitations(A);
    const item = list.find((i) => i.id === invitationId);
    expect(item?.status).toBe("accepted");
    expect(item?.acceptedAt).not.toBeNull();
    // admin cannot revoke an accepted invitation
    const err = await inv.revokeStaffInvitation(A, invitationId).catch((e) => e);
    expect(err).toBeInstanceOf(inv.StaffInvitationError);
    expect(err.status).toBe(409);
  });

  test("an expired invitation is refused (400)", async () => {
    const created = await inv.createStaffInvitation(A, { email: "expired@example.invalid", role: "viewer" });
    await db.staffInvitation.update({
      where: { id: created.invitation.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const err = await inv.acceptStaffInvitation({ token: created.token, password: PASSWORD }).catch((e) => e);
    expect(err).toBeInstanceOf(inv.StaffInvitationError);
    expect(err.status).toBe(400);
    const list = await inv.listStaffInvitations(A);
    expect(list.find((i) => i.id === created.invitation.id)?.status).toBe("expired");
  });

  test("weak passwords and the email-as-password are refused (400) with no user created", async () => {
    const created = await inv.createStaffInvitation(A, { email: "weak@example.invalid", role: "viewer" });
    for (const bad of ["short", "aaaaaaaaaaaaaaa", "weak@example.invalid", 12345678901234]) {
      const err = await inv.acceptStaffInvitation({ token: created.token, password: bad }).catch((e) => e);
      expect(err).toBeInstanceOf(inv.StaffInvitationError);
      expect(err.status).toBe(400);
    }
    expect(await db.user.findUnique({ where: { email: "weak@example.invalid" } })).toBeNull();
    // and the invitation is still pending, not burned by a refused attempt
    const row = await db.staffInvitation.findUnique({ where: { id: created.invitation.id } });
    expect(row!.acceptedAt).toBeNull();
  });

  test("a malformed or unknown token is the generic 400", async () => {
    for (const bad of ["", "short", "x".repeat(80), 42, null]) {
      const err = await inv.acceptStaffInvitation({ token: bad, password: PASSWORD }).catch((e) => e);
      expect(err).toBeInstanceOf(inv.StaffInvitationError);
      expect(err.status).toBe(400);
    }
  });

  test("if the email becomes a user before acceptance, acceptance is 409", async () => {
    const email = "raced@example.invalid";
    const created = await inv.createStaffInvitation(A, { email, role: "viewer" });
    await db.user.create({
      data: { organizationId: ORG_B, email, passwordHash: "scrypt$32768$8$1$AA==$AA==", role: "viewer" },
    });
    const err = await inv.acceptStaffInvitation({ token: created.token, password: PASSWORD }).catch((e) => e);
    expect(err).toBeInstanceOf(inv.StaffInvitationError);
    expect(err.status).toBe(409);
    await db.user.deleteMany({ where: { email } });
  });
});

describe("routes (thin wiring)", () => {
  test("POST /api/auth/accept-invite with a bad token answers 400", async () => {
    const { POST } = await import("@/app/api/auth/accept-invite/route");
    const res = await POST(
      new Request("http://localhost/api/auth/accept-invite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: "not-a-real-token", password: PASSWORD }),
      }) as never,
    );
    expect(res.status).toBe(400);
  });

  test("POST /api/staff/invitations with an empty body is a 400 after the gate", async () => {
    const { POST, GET } = await import("@/app/api/staff/invitations/route");
    const res = await POST(
      new Request("http://localhost/api/staff/invitations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }) as never,
    );
    expect(res.status).toBe(400);
    const list = await GET();
    const body = (await list.json()) as { ok: boolean; data?: { invitations: unknown[] } };
    expect(list.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.data!.invitations)).toBe(true);
  });
});
