/**
 * Organisation branches (Phase Five A, tracker P5-1) — registry foundation.
 *
 * Admin-only, always scoped to the principal's organisation. Branches are
 * labels for a future branch-aware workspace; staff/patient assignment,
 * branch-scoped access and per-branch analytics are deliberately not modelled
 * here. Mutations require a real authenticated actor so demo/dev-open can list
 * but cannot write; create/rename are audited with old/new names.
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
}): OrgBranchView {
  return {
    id: branch.id,
    name: branch.name,
    createdAt: branch.createdAt.toISOString(),
    updatedAt: branch.updatedAt.toISOString(),
  };
}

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
    select: { id: true, name: true, createdAt: true, updatedAt: true },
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
    select: { id: true, name: true, createdAt: true, updatedAt: true },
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
    select: { id: true, name: true, createdAt: true, updatedAt: true },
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
    select: { id: true, name: true, createdAt: true, updatedAt: true },
  });
  await audit(
    "org.branch_renamed",
    { branchId: updated.id, oldName: existing.name, newName: updated.name },
    { organizationId: principal.organizationId, actorId },
  );
  return serializeBranch(updated);
}
