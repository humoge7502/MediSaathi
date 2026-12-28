/**
 * Account password security: self-service password change and admin-issued
 * one-time password reset tokens.
 *
 * Security properties
 *  - Password change requires an authenticated principal (a real User id), the
 *    current password, the shared password policy, and a password different
 *    from the current one. It revokes every session for the user.
 *  - Reset tokens are returned raw once, stored only as SHA-256, expire after
 *    30 minutes, are single-use (conditional claim inside a transaction), and
 *    are scoped to the issuing admin's organisation.
 *  - Only an owner may issue a reset for an owner account.
 *  - Issuing a reset and completing a reset both revoke the target's existing
 *    sessions. Completion does not create a session; the user signs in again.
 *  - Tokens and passwords never enter audit metadata.
 */
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import { normalizeEmail } from "@/lib/email";
import { hashPassword, passwordProblemForEmail, verifyPassword } from "@/lib/password";
import type { Principal } from "@/lib/session";

export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const RESET_TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/;

export class AccountSecurityError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AccountSecurityError";
    this.status = status;
  }
}

export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function requireAuthenticated(principal: Principal): string {
  if (!principal.authenticated || !principal.userId) {
    throw new AccountSecurityError("Authentication required for this action", 401);
  }
  return principal.userId;
}

/** Change the signed-in user's password and revoke every session. */
export async function changePassword(
  principal: Principal,
  input: { currentPassword: unknown; newPassword: unknown },
): Promise<void> {
  const userId = requireAuthenticated(principal);
  const currentPassword = input.currentPassword;
  const newPassword = input.newPassword;
  if (typeof currentPassword !== "string" || !currentPassword) {
    throw new AccountSecurityError("Current password is required", 400);
  }
  if (typeof newPassword !== "string") {
    throw new AccountSecurityError("New password is required", 400);
  }

  const user = await db.user.findFirst({
    where: { id: userId, organizationId: principal.organizationId },
  });
  if (!user) throw new AccountSecurityError("No authenticated account for this action", 401);

  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw new AccountSecurityError("Current password is incorrect", 400);
  }
  const problem = passwordProblemForEmail(newPassword, user.email);
  if (problem) throw new AccountSecurityError(problem, 400);
  if (await verifyPassword(newPassword, user.passwordHash)) {
    throw new AccountSecurityError("New password must be different from the current password", 400);
  }

  const passwordHash = await hashPassword(newPassword);
  const now = new Date();
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash } }),
    db.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } }),
  ]);
  await audit("auth.password_changed", {}, {
    organizationId: principal.organizationId,
    actorId: user.id,
  });
}

/** Issue a one-time reset token for a user in the caller's organisation. */
export async function issuePasswordReset(
  principal: Principal,
  input: { email: unknown },
): Promise<{ reset: { id: string; userId: string; expiresAt: string }; token: string }> {
  const adminId = requireAuthenticated(principal);
  if (!roleAllows(principal.role, "admin")) {
    throw new AccountSecurityError("forbidden for this role", 403);
  }
  const email = normalizeEmail(input.email);
  if (!email) throw new AccountSecurityError("A valid email address is required", 400);

  const target = await db.user.findUnique({ where: { email } });
  if (!target || target.organizationId !== principal.organizationId) {
    throw new AccountSecurityError("User not found in this organisation", 404);
  }
  if (target.disabledAt) {
    throw new AccountSecurityError("This account is disabled; reactivate it first", 409);
  }
  if (target.role === "owner" && principal.role !== "owner") {
    throw new AccountSecurityError("only an owner may reset an owner account", 403);
  }

  const now = new Date();
  const token = randomBytes(32).toString("base64url");
  const row = await db.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: target.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { revokedAt: now },
    });
    const created = await tx.passwordResetToken.create({
      data: {
        userId: target.id,
        tokenHash: hashResetToken(token),
        expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
        createdById: adminId,
      },
    });
    await tx.session.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return created;
  });
  await audit(
    "auth.password_reset_issued",
    { targetUserId: target.id, targetRole: target.role, resetId: row.id },
    { organizationId: principal.organizationId, actorId: adminId },
  );
  return {
    reset: { id: row.id, userId: target.id, expiresAt: row.expiresAt.toISOString() },
    token,
  };
}

/** Consume a reset token and set a new password. No session is created. */
export async function acceptPasswordReset(input: {
  token: unknown;
  password: unknown;
}): Promise<{ userId: string; email: string }> {
  const { token, password } = input;
  if (typeof token !== "string" || !RESET_TOKEN_RE.test(token)) {
    throw new AccountSecurityError("This reset link is not valid or has expired", 400);
  }
  if (typeof password !== "string") {
    throw new AccountSecurityError("Password is required", 400);
  }
  const row = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
    include: { user: true },
  });
  const now = new Date();
  if (!row) throw new AccountSecurityError("This reset link is not valid or has expired", 400);
  if (row.usedAt) throw new AccountSecurityError("This reset link has already been used", 409);
  if (row.revokedAt || row.expiresAt <= now) {
    throw new AccountSecurityError("This reset link is not valid or has expired", 400);
  }
  if (row.user.disabledAt) {
    throw new AccountSecurityError("This reset link is not valid or has expired", 400);
  }
  const problem = passwordProblemForEmail(password, row.user.email);
  if (problem) throw new AccountSecurityError(problem, 400);
  if (await verifyPassword(password, row.user.passwordHash)) {
    throw new AccountSecurityError("New password must be different from the current password", 400);
  }

  const passwordHash = await hashPassword(password);
  const user = await db.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      throw new AccountSecurityError("This reset link has already been used", 409);
    }
    const updated = await tx.user.update({
      where: { id: row.userId },
      data: { passwordHash },
      select: { id: true, email: true, organizationId: true },
    });
    await tx.session.updateMany({
      where: { userId: row.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await tx.passwordResetToken.updateMany({
      where: { userId: row.userId, id: { not: row.id }, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    return updated;
  });
  await audit("auth.password_reset_completed", { resetId: row.id }, {
    organizationId: user.organizationId,
    actorId: user.id,
  });
  return { userId: user.id, email: user.email };
}
