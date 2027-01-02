/**
 * Organisation branches (Phase Five A, tracker P5-1) — registry + assignment.
 *
 * Admin-only, always scoped to the principal's organisation. Branches are
 * labels a workspace can group staff and patients by; `User.branchId` and
 * `Patient.branchId` are nullable keys set only through this module, and a
 * branch must belong to the same organisation. Branch-scoped access and
 * per-branch analytics are deliberately not modelled here yet. Mutations
 * require a real authenticated actor so demo/dev-open can list but cannot
 * write; create/rename/assign/unassign are audited.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export const BRANCH_NAME_MAX = 80;

export interface OrgBranchView {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  staffCount: number;
  patientCount: number;
}

export interface BranchAssignment {
  targetId: string;
  branchId: string | null;
}

export class OrgBranchError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "OrgBranchError";
    this.status = status;
  }
}

function requireAdmin(principal: Principal): void {
  if (!roleAllows(principal.role, "admin")) {
    throw new OrgBranchError("forbidden for this role", 403);
  }
}

function requireAuthenticated(principal: Principal): string {
  if (!principal.authenticated || !principal.userId) {
    throw new OrgBranchError("Authentication required for this action", 401);
  }
  return principal.userId;
}

function validateName(raw: unknown): string {
  if (typeof raw !== "string") throw new OrgBranchError("Branch name is required", 400);
  const name = raw.trim();
  if (name.length === 0) throw new OrgBranchError("Branch name is required", 400);
  if (name.length > BRANCH_NAME_MAX) {
    throw new OrgBranchError(`Branch name must be ${BRANCH_NAME_MAX} characters or fewer`, 400);
  }
  if (/[\u0000-\u001f\u007f]/.test(name)) {
    throw new OrgBranchError("Branch name contains unsupported control characters", 400);
  }
  return name;
}

function serializeBranch(branch: {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  _count?: { users?: number; patients?: number };
}): OrgBranchView {
  return {
    id: branch.id,
    name: branch.name,
    createdAt: branch.createdAt.toISOString(),
    updatedAt: branch.updatedAt.toISOString(),
    staffCount: branch._count?.users ?? 0,
    patientCount: branch._count?.patients ?? 0,
  };
}

const BRANCH_SELECT = {
  id: true,
  name: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { users: true, patients: true } },
} as const;

async function requireOrganisation(principal: Principal): Promise<void> {
  const org = await db.organization.findUnique({
    where: { id: principal.organizationId },
    select: { id: true },
  });
  if (!org) throw new OrgBranchError("Organisation not found", 404);
}

export async function listOrgBranches(principal: Principal): Promise<OrgBranchView[]> {
  requireAdmin(principal);
  await requireOrganisation(principal);
  const rows = await db.branch.findMany({
    where: { organizationId: principal.organizationId },
    orderBy: { name: "asc" },
    select: BRANCH_SELECT,
  });
  return rows.map(serializeBranch);
}

export async function createOrgBranch(
  principal: Principal,
  input: { name: unknown },
): Promise<OrgBranchView> {
  requireAdmin(principal);
  const actorId = requireAuthenticated(principal);
  const name = validateName(input.name);
  await requireOrganisation(principal);
  const existing = await db.branch.findUnique({
    where: { organizationId_name: { organizationId: principal.organizationId, name } },
    select: { id: true },
  });
  if (existing) throw new OrgBranchError("A branch with that name already exists", 409);
  const created = await db.branch.create({
    data: { organizationId: principal.organizationId, name },
    select: BRANCH_SELECT,
  });
  await audit(
    "org.branch_created",
    { branchId: created.id, name: created.name },
    { organizationId: principal.organizationId, actorId },
  );
  return serializeBranch(created);
}

export async function renameOrgBranch(
  principal: Principal,
  input: { branchId: unknown; name: unknown },
): Promise<OrgBranchView> {
  requireAdmin(principal);
  const actorId = requireAuthenticated(principal);
  if (typeof input.branchId !== "string" || input.branchId.length === 0 || input.branchId.length > 64) {
    throw new OrgBranchError("branchId is required", 400);
  }
  const name = validateName(input.name);
  const existing = await db.branch.findFirst({
    where: { id: input.branchId, organizationId: principal.organizationId },
    select: BRANCH_SELECT,
  });
  if (!existing) throw new OrgBranchError("Branch not found", 404);
  if (existing.name === name) return serializeBranch(existing);
  const duplicate = await db.branch.findUnique({
    where: { organizationId_name: { organizationId: principal.organizationId, name } },
    select: { id: true },
  });
  if (duplicate && duplicate.id !== existing.id) {
    throw new OrgBranchError("A branch with that name already exists", 409);
  }
  const updated = await db.branch.update({
    where: { id: existing.id },
    data: { name },
    select: BRANCH_SELECT,
  });
  await audit(
    "org.branch_renamed",
    { branchId: updated.id, oldName: existing.name, newName: updated.name },
    { organizationId: principal.organizationId, actorId },
  );
  return serializeBranch(updated);
}

// ---------------------------------------------------------------- assignment

function requireTargetId(raw: unknown, field: string): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 64) {
    throw new OrgBranchError(`${field} is required`, 400);
  }
  return raw;
}

/** `null`/`undefined` unassigns; anything else must be a branch id string. */
function readBranchId(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 64) {
    throw new OrgBranchError("branchId must be a branch id or null", 400);
  }
  return raw;
}

async function requireBranchInOrg(principal: Principal, branchId: string): Promise<void> {
  const branch = await db.branch.findFirst({
    where: { id: branchId, organizationId: principal.organizationId },
    select: { id: true },
  });
  if (!branch) throw new OrgBranchError("Not found", 404);
}

/**
 * Set or clear a staff member's branch (admin, authenticated actor).
 * The target user and the branch must both belong to the caller's organisation;
 * foreign or missing ids share one 404 (no existence oracle). An unchanged
 * assignment is a no-op with no audit row.
 */
export async function assignStaffToBranch(
  principal: Principal,
  input: { userId: unknown; branchId?: unknown },
): Promise<BranchAssignment> {
  requireAdmin(principal);
  const actorId = requireAuthenticated(principal);
  const userId = requireTargetId(input.userId, "userId");
  const branchId = readBranchId(input.branchId);
  await requireOrganisation(principal);
  const target = await db.user.findFirst({
    where: { id: userId, organizationId: principal.organizationId },
    select: { id: true, branchId: true },
  });
  if (!target) throw new OrgBranchError("Not found", 404);
  if (branchId !== null) await requireBranchInOrg(principal, branchId);
  if ((target.branchId ?? null) === branchId) return { targetId: target.id, branchId };
  const result = await db.user.updateMany({
    where: { id: target.id, organizationId: principal.organizationId },
    data: { branchId },
  });
  if (result.count === 0) throw new OrgBranchError("Not found", 404);
  await audit(
    branchId ? "org.branch_staff_assigned" : "org.branch_staff_unassigned",
    { userId: target.id, branchId },
    { organizationId: principal.organizationId, actorId },
  );
  return { targetId: target.id, branchId };
}

/**
 * Set or clear a patient's branch (admin, authenticated actor). Same scoping
 * and anti-oracle law as staff assignment; audit carries ids only, no patient
 * name or clinical data.
 */
export async function assignPatientToBranch(
  principal: Principal,
  input: { patientId: unknown; branchId?: unknown },
): Promise<BranchAssignment> {
  requireAdmin(principal);
  const actorId = requireAuthenticated(principal);
  const patientId = requireTargetId(input.patientId, "patientId");
  const branchId = readBranchId(input.branchId);
  await requireOrganisation(principal);
  const target = await db.patient.findFirst({
    where: { id: patientId, organizationId: principal.organizationId },
    select: { id: true, branchId: true },
  });
  if (!target) throw new OrgBranchError("Not found", 404);
  if (branchId !== null) await requireBranchInOrg(principal, branchId);
  if ((target.branchId ?? null) === branchId) return { targetId: target.id, branchId };
  const result = await db.patient.updateMany({
    where: { id: target.id, organizationId: principal.organizationId },
    data: { branchId },
  });
  if (result.count === 0) throw new OrgBranchError("Not found", 404);
  await audit(
    branchId ? "org.branch_patient_assigned" : "org.branch_patient_unassigned",
    { patientId: target.id, branchId },
    { organizationId: principal.organizationId, actorId },
  );
  return { targetId: target.id, branchId };
}
