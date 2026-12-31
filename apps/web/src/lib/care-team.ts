/**
 * Per-patient care team (Phase Five C/D, tracker P5-18) — assigns a
 * same-organisation clinical staff member to a patient's care team, lists the
 * team, and removes a member.
 *
 * A coordination label only: no route derives access from a care-team row and
 * no workflow consults it. Validation mirrors queue assignment — the target
 * must be a same-organisation user with the `clinical_write` capability who is
 * not disabled, and every refusal is one 422 (anti-oracle). Organisation-scoped
 * from the principal; a foreign or missing patient is a single 404. The list
 * returns ids, roles and timestamps — never staff email addresses.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import { isRole } from "@/lib/session";
import type { Principal } from "@/lib/session";

export class CareTeamError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "CareTeamError";
    this.status = status;
  }
}

const PATIENT_ID_RE = /^[a-z0-9]{20,36}$/i;

export interface CareTeamMemberView {
  userId: string;
  role: string | null;
  assignedAt: string;
  assignedById: string | null;
  assignedByRole: string | null;
}

function requireClinical(principal: Principal): void {
  if (!roleAllows(principal.role, "clinical_write")) {
    throw new CareTeamError("forbidden for this role", 403);
  }
}

async function patientInOrg(principal: Principal, patientId: unknown): Promise<string> {
  const id = typeof patientId === "string" ? patientId : "";
  if (!PATIENT_ID_RE.test(id)) throw new CareTeamError("patientId is required", 400);
  const patient = await db.patient.findFirst({
    where: { id, organizationId: principal.organizationId },
    select: { id: true },
  });
  if (!patient) throw new CareTeamError("Patient not found", 404);
  return patient.id;
}

export async function listCareTeam(
  principal: Principal,
  patientIdRaw: unknown,
): Promise<{ patientId: string; members: CareTeamMemberView[]; count: number }> {
  requireClinical(principal);
  const patientId = await patientInOrg(principal, patientIdRaw);
  const rows = await db.patientCareAssignment.findMany({
    where: { patientId, organizationId: principal.organizationId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { userId: true, assignedById: true, createdAt: true },
  });
  const ids = [
    ...new Set(
      [...rows.map((r) => r.userId), ...rows.map((r) => r.assignedById)].filter(
        (id): id is string => id !== null,
      ),
    ),
  ];
  const users = ids.length
    ? await db.user.findMany({
        where: { id: { in: ids }, organizationId: principal.organizationId },
        select: { id: true, role: true },
      })
    : [];
  const roleById = new Map(users.map((u) => [u.id, u.role]));
  const members: CareTeamMemberView[] = rows.map((row) => ({
    userId: row.userId,
    role: roleById.get(row.userId) ?? null,
    assignedAt: row.createdAt.toISOString(),
    assignedById: row.assignedById,
    assignedByRole: row.assignedById ? (roleById.get(row.assignedById) ?? null) : null,
  }));
  return { patientId, members, count: members.length };
}

/** Assign (assigned: true) or remove (assigned: false) a care-team member. */
export async function setCareTeamMember(
  principal: Principal,
  input: { patientId: unknown; userId: unknown; assigned: unknown },
): Promise<{ patientId: string; userId: string; assigned: boolean; changed: boolean }> {
  requireClinical(principal);
  const patientId = await patientInOrg(principal, input.patientId);
  if (typeof input.assigned !== "boolean") {
    throw new CareTeamError("assigned must be true or false", 400);
  }
  if (
    typeof input.userId !== "string" ||
    input.userId.length === 0 ||
    input.userId.length > 64
  ) {
    throw new CareTeamError("userId must be a user id", 400);
  }
  const userId = input.userId;

  if (input.assigned) {
    const target = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, organizationId: true, role: true, disabledAt: true },
    });
    const role = target && isRole(target.role) ? target.role : "viewer";
    // ONE ANSWER for no-such-user, another organisation, disabled and a role
    // that cannot resolve clinical fields — an assignee lookup must not become a
    // cross-tenant user-enumeration oracle.
    if (
      !target ||
      target.organizationId !== principal.organizationId ||
      target.disabledAt ||
      !roleAllows(role, "clinical_write")
    ) {
      throw new CareTeamError("user is not a clinical reviewer in this organisation", 422);
    }
    const existing = await db.patientCareAssignment.findUnique({
      where: { patientId_userId: { patientId, userId } },
      select: { id: true },
    });
    if (existing) return { patientId, userId, assigned: true, changed: false };
    await db.patientCareAssignment.create({
      data: {
        organizationId: principal.organizationId,
        patientId,
        userId,
        assignedById: principal.userId ?? null,
      },
    });
    await audit(
      "patient.care_assigned",
      { patientId, userId },
      { organizationId: principal.organizationId, actorId: principal.userId },
    );
    return { patientId, userId, assigned: true, changed: true };
  }

  const deleted = await db.patientCareAssignment.deleteMany({
    where: { patientId, userId, organizationId: principal.organizationId },
  });
  if (deleted.count > 0) {
    await audit(
      "patient.care_removed",
      { patientId, userId },
      { organizationId: principal.organizationId, actorId: principal.userId },
    );
  }
  return { patientId, userId, assigned: false, changed: deleted.count > 0 };
}
