/**
 * Staff lifecycle management (Phase Five A/B): role changes and activation.
 *
 * SECURITY PROPERTIES
 *  - Admin-only and organisation-scoped: only an admin may list staff or act;
 *    list returns id/email/role/disabledAt/isSelf and never a password hash or
 *    session token. Mutations additionally require an authenticated principal,
 *    so the demo/dev-open anonymous owner can view the directory but cannot
 *    change an account.
 *  - Owner authority: only an owner may manage another owner account, matching
 *    invitations and password resets. A foreign or missing user id is the same
 *    404 as an unknown id (no existence oracle across clinics).
 *  - Lockout guards: a caller cannot change their own role or deactivate their
 *    own account, and an organisation must always keep at least one active
 *    owner. Role changes require an active account.
 *  - Deactivation is immediate: `disabledAt` blocks login directly, every
 *    session lookup also rejects a disabled user (defense in depth), existing
 *    sessions are revoked, and outstanding password-reset tokens are revoked.
 *    Reactivation clears only `disabledAt`; old sessions stay dead.
 *  - Role changes revoke sessions too; the next login resolves the new role.
 *  - Audit events carry the actor, organisation and target id, never a
 *    password, session token or reset token.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import { isRole, ROLES, type Principal } from "@/lib/session";

export interface StaffMemberSummary {
  id: string;
  email: string;
  role: string;
  disabledAt: string | null;
  isSelf: boolean;
  /** Branch assignment (P5-1/P5-10); null when unassigned. */
  branchId: string | null;
  branchName: string | null;
}

export class StaffManagementError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "StaffManagementError";
    this.status = status;
  }
}

function requireAdmin(principal: Principal): void {
  if (!roleAllows(principal.role, "admin")) {
    throw new StaffManagementError("forbidden for this role", 403);
  }
}

function requireAuthenticated(principal: Principal): string {
  if (!principal.authenticated || !principal.userId) {
    throw new StaffManagementError("Authentication required for this action", 401);
  }
  return principal.userId;
}

function requireUserId(raw: unknown): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 64) {
    throw new StaffManagementError("userId is required", 400);
  }
  return raw;
}

function summarize(
  row: {
    id: string;
    email: string;
    role: string;
    disabledAt: Date | null;
    branchId?: string | null;
    branch?: { name: string } | null;
  },
  principal: Principal,
): StaffMemberSummary {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    disabledAt: row.disabledAt?.toISOString() ?? null,
    isSelf: row.id === principal.userId,
    branchId: row.branchId ?? null,
    branchName: row.branch?.name ?? null,
  };
}

/** Staff directory of the caller's organisation, id/email/role only. */
export async function listOrgStaff(principal: Principal): Promise<StaffMemberSummary[]> {
  requireAdmin(principal);
  const rows = await db.user.findMany({
    where: { organizationId: principal.organizationId },
    select: { id: true, email: true, role: true, disabledAt: true, branchId: true, branch: { select: { name: true } } },
    orderBy: { email: "asc" },
    take: 500,
  });
  return rows.map((row) => summarize(row, principal));
}

/** Change a user's role; both the target and the caller must be active. */
export async function changeStaffRole(
  principal: Principal,
  input: { userId: unknown; role: unknown },
): Promise<StaffMemberSummary> {
  requireAdmin(principal);
  const actorId = requireAuthenticated(principal);
  const userId = requireUserId(input.userId);
  if (!isRole(input.role)) {
    throw new StaffManagementError(`role must be one of: ${ROLES.join(", ")}`, 400);
  }
  const role = input.role;
  const now = new Date();

  const result = await db.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id: userId, organizationId: principal.organizationId },
      select: { id: true, email: true, role: true, disabledAt: true, branchId: true, branch: { select: { name: true } } },
    });
    if (!target) throw new StaffManagementError("Staff member not found", 404);
    if (target.id === actorId) {
      throw new StaffManagementError("You cannot change your own role", 409);
    }
    if ((target.role === "owner" || role === "owner") && principal.role !== "owner") {
      throw new StaffManagementError("only an owner may manage an owner account", 403);
    }
    if (target.disabledAt) {
      throw new StaffManagementError("Reactivate this account before changing its role", 409);
    }
    if (target.role === role) {
      return { summary: summarize(target, principal), changed: false, targetId: target.id, oldRole: target.role };
    }
    if (target.role === "owner") {
      const otherActiveOwners = await tx.user.count({
        where: {
          organizationId: principal.organizationId,
          role: "owner",
          disabledAt: null,
          id: { not: target.id },
        },
      });
      if (otherActiveOwners === 0) {
        throw new StaffManagementError("An organisation must keep at least one active owner", 409);
      }
    }

    const updated = await tx.user.update({
      where: { id: target.id },
      data: { role },
      select: { id: true, email: true, role: true, disabledAt: true, branchId: true, branch: { select: { name: true } } },
    });
    await tx.session.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return { summary: summarize(updated, principal), changed: true, targetId: target.id, oldRole: target.role };
  });

  if (result.changed) {
    await audit(
      "staff.role_changed",
      { targetUserId: result.targetId, oldRole: result.oldRole, newRole: role },
      { organizationId: principal.organizationId, actorId },
    );
  }
  return result.summary;
}

/** Deactivate or reactivate a user. Deactivation revokes sessions and reset tokens. */
export async function setStaffDisabled(
  principal: Principal,
  input: { userId: unknown; disabled: unknown },
): Promise<StaffMemberSummary> {
  requireAdmin(principal);
  const actorId = requireAuthenticated(principal);
  const userId = requireUserId(input.userId);
  if (typeof input.disabled !== "boolean") {
    throw new StaffManagementError("disabled must be true or false", 400);
  }
  const disabled = input.disabled;
  const now = new Date();

  const result = await db.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id: userId, organizationId: principal.organizationId },
      select: { id: true, email: true, role: true, disabledAt: true, branchId: true, branch: { select: { name: true } } },
    });
    if (!target) throw new StaffManagementError("Staff member not found", 404);
    if (disabled && target.id === actorId) {
      throw new StaffManagementError("You cannot deactivate your own account", 409);
    }
    if (target.role === "owner" && principal.role !== "owner") {
      throw new StaffManagementError("only an owner may manage an owner account", 403);
    }
    if ((target.disabledAt !== null) === disabled) {
      return { summary: summarize(target, principal), changed: false, targetId: target.id, targetRole: target.role };
    }
    if (disabled && target.role === "owner") {
      const otherActiveOwners = await tx.user.count({
        where: {
          organizationId: principal.organizationId,
          role: "owner",
          disabledAt: null,
          id: { not: target.id },
        },
      });
      if (otherActiveOwners === 0) {
        throw new StaffManagementError("An organisation must keep at least one active owner", 409);
      }
    }

    const updated = await tx.user.update({
      where: { id: target.id },
      data: { disabledAt: disabled ? now : null },
      select: { id: true, email: true, role: true, disabledAt: true, branchId: true, branch: { select: { name: true } } },
    });
    if (disabled) {
      await tx.passwordResetToken.updateMany({
        where: { userId: target.id, usedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
    }
    // Always kill live sessions on a status change: deactivation obviously must,
    // and reactivation must not resurrect a row created while the account was
    // disabled (createSession itself refuses that, but this is defense in depth).
    await tx.session.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return { summary: summarize(updated, principal), changed: true, targetId: target.id, targetRole: target.role };
  });

  if (result.changed) {
    await audit(
      disabled ? "staff.deactivated" : "staff.reactivated",
      { targetUserId: result.targetId, targetRole: result.targetRole },
      { organizationId: principal.organizationId, actorId },
    );
  }
  return result.summary;
}
