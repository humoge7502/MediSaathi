/**
 * Staff invitations (Phase Five A/B) — how a clinic adds a user without a
 * shared password, without an email service, and without trusting the caller.
 *
 * SECURITY PROPERTIES
 *  - The raw invitation token is returned ONCE by create and never stored: the
 *    table holds its SHA-256 (`tokenHash`), so a database read cannot accept an
 *    invitation.
 *  - Invitations are org-scoped: only an admin-role principal of the caller's
 *    organisation can create / list / revoke. Assigning an id from another
 *    organisation answers 404, not "forbidden".
 *  - Role escalation: an `admin` may invite admin / clinician / reviewer /
 *    caregiver / viewer, but only an `owner` may invite another `owner`.
 *  - Single use: accepting marks `acceptedAt` in a conditional update inside the
 *    transaction; a second attempt (or a cross-request race) is a 409, and the
 *    user row + marking roll back together if the user cannot be created.
 *  - Expiry: INVITATION_TTL_MS (7 days); a revoked or expired token is refused
 *    with the same generic message as an unknown one.
 *  - Accepting sets the password with the existing scrypt KDF and validates it
 *    with `passwordProblem` (length >= 12, not repetitive); the email itself
 *    cannot be the password.
 *  - There is no email delivery in this build: the creating admin is expected to
 *    deliver the token out-of-band. Never log it on the server.
 */
import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import { hashPassword, passwordProblem } from "@/lib/password";
import { createSession, isRole, ROLES, type Principal } from "@/lib/session";

/** Seven days from creation. */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/;

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export interface StaffInvitationSummary {
  id: string;
  email: string;
  role: string;
  invitedById: string | null;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  status: InvitationStatus;
}

export class StaffInvitationError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "StaffInvitationError";
    this.status = status;
  }
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  if (!EMAIL_RE.test(email)) return null;
  return email;
}

function requireAdmin(principal: Principal): void {
  if (!roleAllows(principal.role, "admin")) {
    throw new StaffInvitationError("forbidden for this role", 403);
  }
}

type InvitationRow = {
  id: string;
  email: string;
  role: string;
  invitedById: string | null;
  createdAt: Date;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
};

function summarize(row: InvitationRow, now = new Date()): StaffInvitationSummary {
  const status: InvitationStatus = row.acceptedAt
    ? "accepted"
    : row.revokedAt
      ? "revoked"
      : row.expiresAt <= now
        ? "expired"
        : "pending";
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    invitedById: row.invitedById,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    acceptedAt: row.acceptedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
    status,
  };
}

/** Create an invitation and return the raw token ONCE (never stored, never logged). */
export async function createStaffInvitation(
  principal: Principal,
  input: { email: unknown; role: unknown },
): Promise<{ invitation: StaffInvitationSummary; token: string }> {
  requireAdmin(principal);
  const email = normalizeEmail(input.email);
  if (!email) throw new StaffInvitationError("A valid email address is required", 400);
  if (!isRole(input.role)) {
    throw new StaffInvitationError(`role must be one of: ${ROLES.join(", ")}`, 400);
  }
  const role = input.role;
  if (role === "owner" && principal.role !== "owner") {
    throw new StaffInvitationError("only an owner may invite another owner", 403);
  }

  const now = new Date();
  const existingUser = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) {
    // One answer for "already a user in this clinic" and "already a user
    // elsewhere": the invite form must not become an account-existence oracle.
    throw new StaffInvitationError("This email cannot be invited", 409);
  }

  // Re-inviting the same email rotates the token: any still-pending invitation
  // for it is revoked so only the newest link works.
  await db.staffInvitation.updateMany({
    where: {
      organizationId: principal.organizationId,
      email,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    data: { revokedAt: now },
  });

  const token = randomBytes(32).toString("base64url");
  const row = await db.staffInvitation.create({
    data: {
      organizationId: principal.organizationId,
      email,
      role,
      tokenHash: hashInvitationToken(token),
      invitedById: principal.userId,
      expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
    },
  });
  await audit(
    "staff.invitation.created",
    { invitationId: row.id, role },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  return { invitation: summarize(row, now), token };
}

/** Invitations of the caller's organisation, newest first. Never includes the token or hash. */
export async function listStaffInvitations(principal: Principal): Promise<StaffInvitationSummary[]> {
  requireAdmin(principal);
  const rows = await db.staffInvitation.findMany({
    where: { organizationId: principal.organizationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
  });
  const now = new Date();
  return rows.map((row) => summarize(row, now));
}

/** Revoke a pending invitation. An id from another organisation answers 404. */
export async function revokeStaffInvitation(
  principal: Principal,
  invitationId: unknown,
): Promise<StaffInvitationSummary> {
  requireAdmin(principal);
  if (typeof invitationId !== "string" || invitationId.length === 0 || invitationId.length > 64) {
    throw new StaffInvitationError("invitationId is required", 400);
  }
  const row = await db.staffInvitation.findFirst({
    where: { id: invitationId, organizationId: principal.organizationId },
  });
  if (!row) throw new StaffInvitationError("Invitation not found", 404);
  if (row.acceptedAt) throw new StaffInvitationError("Invitation has already been accepted", 409);
  if (row.revokedAt) return summarize(row);

  const now = new Date();
  const updated = await db.staffInvitation.update({ where: { id: row.id }, data: { revokedAt: now } });
  await audit(
    "staff.invitation.revoked",
    { invitationId: row.id, role: row.role },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  return summarize(updated, now);
}

export interface AcceptInvitationResult {
  user: { id: string; email: string; role: string };
  organizationId: string;
  /** Raw session token (to be set as the HttpOnly cookie by the route). */
  token: string;
  expiresAt: string;
}

/**
 * Accept an invitation: validate token + password, create the user in the
 * inviting organisation with the invited role, mark the invitation accepted and
 * mint a session. Public (the token is the credential) — the route is under
 * /api/auth/ and is same-origin-protected by the proxy.
 */
export async function acceptStaffInvitation(input: {
  token: unknown;
  password: unknown;
}): Promise<AcceptInvitationResult> {
  const { token, password } = input;
  if (typeof token !== "string" || !TOKEN_RE.test(token)) {
    throw new StaffInvitationError("Invitation is not valid or has expired", 400);
  }
  const invitation = await db.staffInvitation.findUnique({
    where: { tokenHash: hashInvitationToken(token) },
  });
  const now = new Date();
  if (!invitation) throw new StaffInvitationError("Invitation is not valid or has expired", 400);
  if (invitation.acceptedAt) throw new StaffInvitationError("Invitation has already been used", 409);
  if (invitation.revokedAt || invitation.expiresAt <= now) {
    throw new StaffInvitationError("Invitation is not valid or has expired", 400);
  }
  if (!isRole(invitation.role)) {
    throw new StaffInvitationError("Invitation is not valid or has expired", 400);
  }
  if (typeof password !== "string") throw new StaffInvitationError("Password is required", 400);
  const problem = passwordProblem(password);
  if (problem) throw new StaffInvitationError(problem, 400);
  if (password.trim().toLowerCase() === invitation.email) {
    throw new StaffInvitationError("Password must not be the account's email", 400);
  }
  if (await db.user.findUnique({ where: { email: invitation.email }, select: { id: true } })) {
    throw new StaffInvitationError("This invitation can no longer be accepted", 409);
  }

  const passwordHash = await hashPassword(password);
  let user: { id: string; email: string; role: string };
  try {
    user = await db.$transaction(async (tx) => {
      // Conditional claim: the first acceptance wins; a concurrent second
      // caller (or a replay) updates 0 rows and gets the 409 below.
      const claimed = await tx.staffInvitation.updateMany({
        where: { id: invitation.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { acceptedAt: now },
      });
      if (claimed.count !== 1) {
        throw new StaffInvitationError("Invitation has already been used", 409);
      }
      const created = await tx.user.create({
        data: {
          organizationId: invitation.organizationId,
          email: invitation.email,
          passwordHash,
          role: invitation.role,
        },
        select: { id: true, email: true, role: true },
      });
      await tx.staffInvitation.updateMany({
        where: { email: invitation.email, id: { not: invitation.id }, acceptedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
      return created;
    });
  } catch (e) {
    if (e instanceof StaffInvitationError) throw e;
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new StaffInvitationError("This invitation can no longer be accepted", 409);
    }
    throw e;
  }

  const session = await createSession(user.id);
  await audit(
    "staff.invitation.accepted",
    { invitationId: invitation.id, role: user.role },
    { organizationId: invitation.organizationId, actorId: user.id },
  );
  return {
    user,
    organizationId: invitation.organizationId,
    token: session.token,
    expiresAt: session.expiresAt.toISOString(),
  };
}
