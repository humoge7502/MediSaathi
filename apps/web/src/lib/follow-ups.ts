/**
 * Follow-up workflow (Phase Five E, tracker P5-20) — a clinician's follow-up task
 * for a patient (reason + optional due date), its list, and its resolution
 * (done / cancelled with an outcome note).
 *
 * Coordination record only: no notification is sent (there is no email delivery
 * in this build), no workflow is gated on a follow-up, and nothing here makes a
 * clinical claim. Organisation-scoped from the principal — a foreign or missing
 * patient/follow-up is one 404. Clinical roles only. Audit rows carry ids and
 * the resolved status only — never the free-text reason or note.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import { isFeatureEnabled } from "@/lib/feature-flags";
import type { Principal } from "@/lib/session";

export class FollowUpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "FollowUpError";
    this.status = status;
  }
}

export const FOLLOW_UP_STATUSES = ["open", "done", "cancelled"] as const;
export const RESOLUTION_STATUSES = ["done", "cancelled"] as const;
export const MAX_FOLLOW_UP_REASON = 200;
export const MAX_FOLLOW_UP_NOTE = 280;
export const MAX_FOLLOW_UP_LIST = 200;

const PATIENT_ID_RE = /^[a-z0-9]{20,36}$/i;
const FORBIDDEN_CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export interface FollowUpView {
  id: string;
  patientId: string;
  reason: string;
  dueAt: string | null;
  status: "open" | "done" | "cancelled";
  createdById: string | null;
  createdByRole: string | null;
  createdAt: string;
  completedAt: string | null;
  completedById: string | null;
  completedByRole: string | null;
  outcomeNote: string;
}

export interface FollowUpListResult {
  patientId: string;
  followUps: FollowUpView[];
  counts: { open: number; done: number; cancelled: number };
}

function requireClinical(principal: Principal): void {
  if (!roleAllows(principal.role, "clinical_write")) {
    throw new FollowUpError("forbidden for this role", 403);
  }
}

async function patientInOrg(principal: Principal, patientId: unknown): Promise<string> {
  const id = typeof patientId === "string" ? patientId : "";
  if (!PATIENT_ID_RE.test(id)) throw new FollowUpError("patientId is required", 400);
  const patient = await db.patient.findFirst({
    where: { id, organizationId: principal.organizationId },
    select: { id: true },
  });
  if (!patient) throw new FollowUpError("Patient not found", 404);
  return patient.id;
}

function cleanText(raw: unknown, what: string, max: number, required: boolean): string {
  if (raw === undefined || raw === null) {
    if (required) throw new FollowUpError(`${what} is required`, 400);
    return "";
  }
  if (typeof raw !== "string") throw new FollowUpError(`${what} must be text`, 400);
  const text = raw.trim();
  if (required && !text) throw new FollowUpError(`${what} is required`, 400);
  if (text.length > max) {
    throw new FollowUpError(`${what} is too long (max ${max} characters)`, 400);
  }
  if (FORBIDDEN_CONTROL_CHARS.test(text)) {
    throw new FollowUpError(`${what} contains control characters`, 400);
  }
  return text;
}

function parseDueAt(raw: unknown): Date | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string") throw new FollowUpError("dueAt must be an ISO date", 400);
  const trimmed = raw.trim();
  // Accept YYYY-MM-DD (treated as 09:00 UTC that day) or a full ISO timestamp.
  const candidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T09:00:00.000Z` : trimmed;
  const d = new Date(candidate);
  if (Number.isNaN(d.getTime())) throw new FollowUpError("dueAt must be a valid date", 400);
  if (d.getUTCFullYear() < 2000 || d.getUTCFullYear() > 2100) {
    throw new FollowUpError("dueAt is out of range", 400);
  }
  return d;
}

async function viewFor(rows: {
  id: string;
  patientId: string;
  reason: string;
  dueAt: Date | null;
  status: string;
  createdById: string | null;
  createdAt: Date;
  completedAt: Date | null;
  completedById: string | null;
  outcomeNote: string;
}[], organizationId: string): Promise<FollowUpView[]> {
  const ids = [
    ...new Set(
      [...rows.map((r) => r.createdById), ...rows.map((r) => r.completedById)].filter(
        (id): id is string => id !== null,
      ),
    ),
  ];
  const users = ids.length
    ? await db.user.findMany({
        where: { id: { in: ids }, organizationId },
        select: { id: true, role: true },
      })
    : [];
  const roleById = new Map(users.map((u) => [u.id, u.role]));
  return rows.map((row) => ({
    id: row.id,
    patientId: row.patientId,
    reason: row.reason,
    dueAt: row.dueAt ? row.dueAt.toISOString() : null,
    status: row.status as FollowUpView["status"],
    createdById: row.createdById,
    createdByRole: row.createdById ? (roleById.get(row.createdById) ?? null) : null,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    completedById: row.completedById,
    completedByRole: row.completedById ? (roleById.get(row.completedById) ?? null) : null,
    outcomeNote: row.outcomeNote,
  }));
}

/** Create a follow-up task for a same-organisation patient. */
export async function createFollowUp(
  principal: Principal,
  input: { patientId?: unknown; reason?: unknown; dueAt?: unknown },
): Promise<{ followUp: FollowUpView }> {
  requireClinical(principal);
  // P5-23: `follow_ups.create` (available, default on) can be switched off by an
  // admin; existing follow-ups stay readable and resolvable.
  if (!(await isFeatureEnabled(principal.organizationId, "follow_ups.create"))) {
    throw new FollowUpError("Follow-ups are disabled for this organisation", 403);
  }
  const patientId = await patientInOrg(principal, input.patientId);
  const reason = cleanText(input.reason, "reason", MAX_FOLLOW_UP_REASON, true);
  const dueAt = parseDueAt(input.dueAt);

  const row = await db.followUp.create({
    data: {
      organizationId: principal.organizationId,
      patientId,
      reason,
      dueAt,
      createdById: principal.userId ?? null,
    },
    select: {
      id: true,
      patientId: true,
      reason: true,
      dueAt: true,
      status: true,
      createdById: true,
      createdAt: true,
      completedAt: true,
      completedById: true,
      outcomeNote: true,
    },
  });
  await audit(
    "followup.created",
    { followUpId: row.id, patientId: row.patientId, dueAt: row.dueAt ? row.dueAt.toISOString() : null },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  const [view] = await viewFor([row], principal.organizationId);
  return { followUp: view };
}

/** List a patient's follow-ups (newest first) with per-status counts. */
export async function listFollowUps(
  principal: Principal,
  input: { patientId?: unknown; status?: unknown },
): Promise<FollowUpListResult> {
  requireClinical(principal);
  const patientId = await patientInOrg(principal, input.patientId);
  let statusFilter: string | undefined;
  if (input.status !== undefined && input.status !== null && input.status !== "") {
    if (typeof input.status !== "string" || !(FOLLOW_UP_STATUSES as readonly string[]).includes(input.status)) {
      throw new FollowUpError("status must be open, done or cancelled", 400);
    }
    statusFilter = input.status;
  }
  const rows = await db.followUp.findMany({
    where: {
      patientId,
      organizationId: principal.organizationId,
      ...(statusFilter ? { status: statusFilter } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_FOLLOW_UP_LIST,
    select: {
      id: true,
      patientId: true,
      reason: true,
      dueAt: true,
      status: true,
      createdById: true,
      createdAt: true,
      completedAt: true,
      completedById: true,
      outcomeNote: true,
    },
  });
  const followUps = await viewFor(rows, principal.organizationId);
  // Counts cover every follow-up of the patient, not just the filtered,
  // truncated page returned above: ?status=open must still report done/cancelled.
  const grouped = await db.followUp.groupBy({
    by: ["status"],
    where: { patientId, organizationId: principal.organizationId },
    _count: { _all: true },
  });
  const counts = { open: 0, done: 0, cancelled: 0 };
  for (const g of grouped) {
    if (g.status === "open" || g.status === "done" || g.status === "cancelled") {
      counts[g.status] = g._count._all;
    }
  }
  return { patientId, followUps, counts };
}

/** Resolve an open follow-up as done or cancelled, with an optional outcome note. */
export async function resolveFollowUp(
  principal: Principal,
  input: { followUpId?: unknown; status?: unknown; note?: unknown },
): Promise<{ followUp: FollowUpView }> {
  requireClinical(principal);
  const id = typeof input.followUpId === "string" ? input.followUpId : "";
  if (!id || id.length > 64) throw new FollowUpError("followUpId is required", 400);
  const status = typeof input.status === "string" ? input.status : "";
  if (!(RESOLUTION_STATUSES as readonly string[]).includes(status)) {
    throw new FollowUpError("status must be done or cancelled", 400);
  }
  const note = cleanText(input.note, "note", MAX_FOLLOW_UP_NOTE, false);

  const row = await db.followUp.findFirst({
    where: { id, organizationId: principal.organizationId },
    select: { id: true, patientId: true, status: true },
  });
  if (!row) throw new FollowUpError("Follow-up not found", 404);
  if (row.status !== "open") {
    throw new FollowUpError("follow-up is already resolved", 409);
  }
  // Compare-and-set on status: two concurrent resolutions cannot both write
  // their outcome — the loser sees count 0 and gets the 409 the check promises.
  const claimed = await db.followUp.updateMany({
    where: { id: row.id, organizationId: principal.organizationId, status: "open" },
    data: {
      status,
      completedAt: new Date(),
      completedById: principal.userId ?? null,
      outcomeNote: note,
    },
  });
  if (claimed.count !== 1) {
    throw new FollowUpError("follow-up is already resolved", 409);
  }
  const updated = await db.followUp.findUniqueOrThrow({
    where: { id: row.id },
    select: {
      id: true,
      patientId: true,
      reason: true,
      dueAt: true,
      status: true,
      createdById: true,
      createdAt: true,
      completedAt: true,
      completedById: true,
      outcomeNote: true,
    },
  });
  await audit(
    "followup.resolved",
    { followUpId: updated.id, patientId: updated.patientId, status: updated.status },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  const [view] = await viewFor([updated], principal.organizationId);
  return { followUp: view };
}
