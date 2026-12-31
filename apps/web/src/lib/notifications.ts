/**
 * Caregiver notification outbox with a consent gate (Phase Five E, P5-31).
 *
 * Recording intent only: each call evaluates the gate and stores the decision
 * — `ready` when an active caregiver link exists AND the patient's latest
 * `caregiver_sharing` consent is `granted`; `suppressed` with a reason
 * otherwise. There is NO delivery channel in this build: a `ready` row is
 * never sent, and the API says so (`deliveryEnabled: false`, `delivered: false`).
 *
 * Organisation-scoped; clinical roles only; audit rows carry ids/status only —
 * never the caregiver's name.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export class NotificationError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "NotificationError";
    this.status = status;
  }
}

export const NOTIFICATION_KINDS = ["follow_up_due"] as const;
export const CONSENT_TYPE_FOR_CAREGIVER = "caregiver_sharing";
export const DELIVERY_ENABLED = false;
export const MAX_NOTIFICATION_LIST = 100;

const PATIENT_ID_RE = /^[a-z0-9]{20,36}$/i;

export interface NotificationView {
  id: string;
  patientId: string;
  kind: string;
  status: "ready" | "suppressed";
  reason: string;
  caregiverLinkId: string | null;
  caregiverName: string;
  consentRecordId: string | null;
  createdById: string | null;
  createdByRole: string | null;
  createdAt: string;
}

export interface NotificationListResult {
  patientId: string;
  deliveryEnabled: false;
  notifications: NotificationView[];
  counts: { ready: number; suppressed: number };
}

function requireClinical(principal: Principal): void {
  if (!roleAllows(principal.role, "clinical_write")) {
    throw new NotificationError("forbidden for this role", 403);
  }
}

async function patientInOrg(principal: Principal, patientId: unknown): Promise<string> {
  const id = typeof patientId === "string" ? patientId : "";
  if (!PATIENT_ID_RE.test(id)) throw new NotificationError("patientId is required", 400);
  const patient = await db.patient.findFirst({
    where: { id, organizationId: principal.organizationId },
    select: { id: true },
  });
  if (!patient) throw new NotificationError("Patient not found", 404);
  return patient.id;
}

interface OutboxRow {
  id: string;
  patientId: string;
  kind: string;
  status: string;
  reason: string;
  caregiverLinkId: string | null;
  caregiverName: string;
  consentRecordId: string | null;
  createdById: string | null;
  createdAt: Date;
}

async function viewFor(rows: OutboxRow[], organizationId: string): Promise<NotificationView[]> {
  const ids = [...new Set(rows.map((r) => r.createdById).filter((id): id is string => id !== null))];
  const users = ids.length
    ? await db.user.findMany({ where: { id: { in: ids }, organizationId }, select: { id: true, role: true } })
    : [];
  const roleById = new Map(users.map((u) => [u.id, u.role]));
  return rows.map((r) => ({
    id: r.id,
    patientId: r.patientId,
    kind: r.kind,
    status: r.status as NotificationView["status"],
    reason: r.reason,
    caregiverLinkId: r.caregiverLinkId,
    caregiverName: r.caregiverName,
    consentRecordId: r.consentRecordId,
    createdById: r.createdById,
    createdByRole: r.createdById ? (roleById.get(r.createdById) ?? null) : null,
    createdAt: r.createdAt.toISOString(),
  }));
}

const SELECT = {
  id: true,
  patientId: true,
  kind: true,
  status: true,
  reason: true,
  caregiverLinkId: true,
  caregiverName: true,
  consentRecordId: true,
  createdById: true,
  createdAt: true,
} as const;

/**
 * Evaluate the gate and record the outcome. Nothing is sent (no transport).
 */
export async function enqueueCaregiverNotification(
  principal: Principal,
  input: { patientId?: unknown; kind?: unknown; caregiverLinkId?: unknown },
): Promise<{ notification: NotificationView; delivered: false; deliveryEnabled: false }> {
  requireClinical(principal);
  const patientId = await patientInOrg(principal, input.patientId);

  let kind = "follow_up_due";
  if (input.kind !== undefined && input.kind !== null && input.kind !== "") {
    if (typeof input.kind !== "string" || !(NOTIFICATION_KINDS as readonly string[]).includes(input.kind)) {
      throw new NotificationError("kind must be follow_up_due", 400);
    }
    kind = input.kind;
  }

  // Pick the caregiver link: explicit (must belong to this patient) or latest active.
  let link: { id: string; caregiverName: string; revokedAt: Date | null } | null = null;
  if (input.caregiverLinkId !== undefined && input.caregiverLinkId !== null && input.caregiverLinkId !== "") {
    if (typeof input.caregiverLinkId !== "string" || input.caregiverLinkId.length > 64) {
      throw new NotificationError("caregiverLinkId must be an id", 400);
    }
    link = await db.caregiverLink.findFirst({
      where: { id: input.caregiverLinkId, patientId },
      select: { id: true, caregiverName: true, revokedAt: true },
    });
    if (!link) throw new NotificationError("Caregiver link not found", 404);
  } else {
    const latest = await db.caregiverLink.findFirst({
      where: { patientId, revokedAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, caregiverName: true, revokedAt: true },
    });
    link = latest;
  }

  let status = "ready";
  let reason = "";
  let consentRecordId: string | null = null;

  if (!link || link.revokedAt !== null) {
    status = "suppressed";
    reason = "no_active_caregiver";
  } else {
    const consent = await db.consentRecord.findFirst({
      where: { patientId, type: CONSENT_TYPE_FOR_CAREGIVER },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, status: true },
    });
    consentRecordId = consent?.id ?? null;
    if (!consent || consent.status !== "granted") {
      status = "suppressed";
      reason = "no_granted_consent";
    }
  }

  const row = await db.notificationOutbox.create({
    data: {
      organizationId: principal.organizationId,
      patientId,
      kind,
      caregiverLinkId: link?.id ?? null,
      caregiverName: link?.caregiverName ?? "",
      status,
      reason,
      consentRecordId,
      createdById: principal.userId ?? null,
    },
    select: SELECT,
  });
  await audit(
    "notification.outbox_recorded",
    { notificationId: row.id, patientId, kind, status },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  const [view] = await viewFor([row], principal.organizationId);
  return { notification: view, delivered: false, deliveryEnabled: false };
}

/** The patient's outbox rows, newest first, with counts. */
export async function listNotifications(
  principal: Principal,
  input: { patientId?: unknown },
): Promise<NotificationListResult> {
  requireClinical(principal);
  const patientId = await patientInOrg(principal, input.patientId);
  const rows = await db.notificationOutbox.findMany({
    where: { patientId, organizationId: principal.organizationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_NOTIFICATION_LIST,
    select: SELECT,
  });
  const notifications = await viewFor(rows, principal.organizationId);
  const counts = { ready: 0, suppressed: 0 };
  for (const n of notifications) counts[n.status] += 1;
  return { patientId, deliveryEnabled: DELIVERY_ENABLED, notifications, counts };
}
