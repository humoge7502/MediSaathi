/**
 * Organisation settings (Phase Five A, tracker P5-1).
 *
 * The only editable setting in this build is the displayed organisation name.
 * Reads and writes are admin-only and always use the principal's organisation;
 * a caller cannot name another organisation's id. Mutations require a real
 * authenticated principal (the anonymous dev-open owner can read the name but
 * cannot change it). The update is audited with the old and new name.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export const ORGANISATION_NAME_MAX = 120;

export interface OrganisationSettings {
  id: string;
  name: string;
}

export class OrgSettingsError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "OrgSettingsError";
    this.status = status;
  }
}

function requireAdmin(principal: Principal): void {
  if (!roleAllows(principal.role, "admin")) {
    throw new OrgSettingsError("forbidden for this role", 403);
  }
}

function requireAuthenticated(principal: Principal): string {
  if (!principal.authenticated || !principal.userId) {
    throw new OrgSettingsError("Authentication required for this action", 401);
  }
  return principal.userId;
}

export async function getOrgSettings(principal: Principal): Promise<OrganisationSettings> {
  requireAdmin(principal);
  const org = await db.organization.findUnique({
    where: { id: principal.organizationId },
    select: { id: true, name: true },
  });
  if (!org) throw new OrgSettingsError("Organisation not found", 404);
  return org;
}

export async function updateOrgName(
  principal: Principal,
  input: { name: unknown },
): Promise<OrganisationSettings> {
  requireAdmin(principal);
  const actorId = requireAuthenticated(principal);
  if (typeof input.name !== "string") {
    throw new OrgSettingsError("Organisation name is required", 400);
  }
  const name = input.name.trim();
  if (name.length === 0) {
    throw new OrgSettingsError("Organisation name is required", 400);
  }
  if (name.length > ORGANISATION_NAME_MAX) {
    throw new OrgSettingsError(`Organisation name must be ${ORGANISATION_NAME_MAX} characters or fewer`, 400);
  }
  if (/[\u0000-\u001f\u007f]/.test(name)) {
    throw new OrgSettingsError("Organisation name contains unsupported control characters", 400);
  }

  const existing = await db.organization.findUnique({
    where: { id: principal.organizationId },
    select: { id: true, name: true },
  });
  if (!existing) throw new OrgSettingsError("Organisation not found", 404);
  if (existing.name === name) return existing;

  const updated = await db.organization.update({
    where: { id: existing.id },
    data: { name },
    select: { id: true, name: true },
  });
  await audit(
    "org.name_updated",
    { oldName: existing.name, newName: updated.name },
    { organizationId: principal.organizationId, actorId },
  );
  return updated;
}
