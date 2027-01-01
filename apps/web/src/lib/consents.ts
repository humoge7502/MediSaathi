/**
 * Consent record register (Phase Five C, tracker P5-16) — the smallest honest
 * slice: an append-only log of a clinician's recorded consent decision for a
 * patient in their organisation.
 *
 * What it is NOT, stated so the absence is not mistaken for a control:
 *  - Recording a row does not establish a lawful basis and does not gate any
 *    workflow (no route consults these rows before serving a patient).
 *  - The type vocabulary and the policy-version label are engineering
 *    placeholders; the consent policy itself is a human decision (HRD).
 *  - Rows are append-only through this module; the current state for a type is
 *    the newest record for that (patient, type). A withdrawal is a new record,
 *    never an update.
 *  - Organisation-scoped from the principal; a foreign or missing patient is a
 *    single 404; audits record ids/type/status only, never the free-text note.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export class ConsentError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ConsentError";
    this.status = status;
  }
}

export const CONSENT_TYPES = ["care_management", "caregiver_sharing", "follow_up_contact"] as const;
export const CONSENT_STATUSES = ["granted", "withdrawn"] as const;
export const MAX_POLICY_VERSION = 60;
export const MAX_CONSENT_NOTE = 280;

const CONSENT_TYPE_SET = new Set<string>(CONSENT_TYPES);
const CONSENT_STATUS_SET = new Set<string>(CONSENT_STATUSES);
const PATIENT_ID_RE = /^[a-z0-9]{20,36}$/i;
const FORBIDDEN_CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const MAX_RECORDS = 200;

export interface ConsentRecordView {
  id: string;
  patientId: string;
  type: string;
  status: string;
  policyVersion: string;
  recordedById: string | null;
  recordedByRole: string | null;
  note: string;
  createdAt: string;
}

export interface ConsentSummaryRow {
  type: string;
  current: "granted" | "withdrawn" | null;
  since: string | null;
  policyVersion: string | null;
  records: number;
}

export interface ConsentListResult {
  patientId: string;
  records: ConsentRecordView[];
  summary: ConsentSummaryRow[];
  /** Always false: no workflow consults consent records in this build. */
  enforced: false;
}

function requireClinical(principal: Principal): void {
  if (!roleAllows(principal.role, "clinical_write")) {
    throw new ConsentError("forbidden for this role", 403);
  }
}

async function patientInOrg(principal: Principal, patientId: unknown): Promise<string> {
  const id = typeof patientId === "string" ? patientId : "";
  if (!PATIENT_ID_RE.test(id)) throw new ConsentError("patientId is required", 400);
  const patient = await db.patient.findFirst({
    where: { id, organizationId: principal.organizationId },
    select: { id: true },
  });
  if (!patient) throw new ConsentError("Patient not found", 404);
  return patient.id;
}

/** Record one consent decision (granted or withdrawn) for a patient. */
export async function recordConsent(
  principal: Principal,
  input: {
    patientId?: unknown;
    type?: unknown;
    status?: unknown;
    policyVersion?: unknown;
    note?: unknown;
  },
): Promise<{ consent: ConsentRecordView }> {
  requireClinical(principal);
  const patientId = await patientInOrg(principal, input.patientId);

  const type = typeof input.type === "string" ? input.type.trim() : "";
  if (!CONSENT_TYPE_SET.has(type)) {
    throw new ConsentError(`type must be one of: ${CONSENT_TYPES.join(", ")}`, 400);
  }
  const status = typeof input.status === "string" ? input.status.trim() : "";
  if (!CONSENT_STATUS_SET.has(status)) {
    throw new ConsentError("status must be granted or withdrawn", 400);
  }
  const policyVersion = typeof input.policyVersion === "string" ? input.policyVersion.trim() : "";
  if (policyVersion.length < 1 || policyVersion.length > MAX_POLICY_VERSION) {
    throw new ConsentError(
      `policyVersion is required (max ${MAX_POLICY_VERSION} characters)`,
      400,
    );
  }
  if (FORBIDDEN_CONTROL_CHARS.test(policyVersion)) {
    throw new ConsentError("policyVersion contains control characters", 400);
  }
  let note = "";
  if (input.note !== undefined && input.note !== null) {
    if (typeof input.note !== "string") throw new ConsentError("note must be text", 400);
    note = input.note.trim();
    if (note.length > MAX_CONSENT_NOTE) {
      throw new ConsentError(`note is too long (max ${MAX_CONSENT_NOTE} characters)`, 400);
    }
    if (FORBIDDEN_CONTROL_CHARS.test(note)) {
      throw new ConsentError("note contains control characters", 400);
    }
  }

  const row = await db.consentRecord.create({
    data: {
      organizationId: principal.organizationId,
      patientId,
      type,
      status,
      policyVersion,
      recordedById: principal.userId ?? null,
      note,
    },
    select: {
      id: true,
      patientId: true,
      type: true,
      status: true,
      policyVersion: true,
      recordedById: true,
      note: true,
      createdAt: true,
    },
  });
  await audit(
    "consent.recorded",
    { consentId: row.id, patientId: row.patientId, type: row.type, status: row.status },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  const role = await db.user.findUnique({
    where: { id: row.recordedById ?? "" },
    select: { role: true },
  });
  return {
    consent: {
      id: row.id,
      patientId: row.patientId,
      type: row.type,
      status: row.status,
      policyVersion: row.policyVersion,
      recordedById: row.recordedById,
      recordedByRole: role?.role ?? null,
      note: row.note,
      createdAt: row.createdAt.toISOString(),
    },
  };
}

/** Append-only history for one patient (newest first) plus the current state per type. */
export async function listConsents(
  principal: Principal,
  patientIdRaw: unknown,
): Promise<ConsentListResult> {
  requireClinical(principal);
  const patientId = await patientInOrg(principal, patientIdRaw);

  const rows = await db.consentRecord.findMany({
    where: { patientId, organizationId: principal.organizationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_RECORDS,
    select: {
      id: true,
      patientId: true,
      type: true,
      status: true,
      policyVersion: true,
      recordedById: true,
      note: true,
      createdAt: true,
    },
  });

  const recorderIds = [
    ...new Set(rows.map((r) => r.recordedById).filter((id): id is string => id !== null)),
  ];
  const users = recorderIds.length
    ? await db.user.findMany({
        where: { id: { in: recorderIds }, organizationId: principal.organizationId },
        select: { id: true, role: true },
      })
    : [];
  const roleById = new Map(users.map((u) => [u.id, u.role]));

  const records: ConsentRecordView[] = rows.map((row) => ({
    id: row.id,
    patientId: row.patientId,
    type: row.type,
    status: row.status,
    policyVersion: row.policyVersion,
    recordedById: row.recordedById,
    recordedByRole: row.recordedById ? (roleById.get(row.recordedById) ?? null) : null,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
  }));

  // Current state per known type = newest record for that type, resolved from
  // its own query so a type whose newest record is older than the 200-row page
  // still reports its true current state and count (never derived from the page).
  const [latestRows, grouped] = await Promise.all([
    Promise.all(
      CONSENT_TYPES.map((type) =>
        db.consentRecord.findFirst({
          where: { patientId, organizationId: principal.organizationId, type },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: { type: true, status: true, policyVersion: true, createdAt: true },
        }),
      ),
    ),
    db.consentRecord.groupBy({
      by: ["type"],
      where: { patientId, organizationId: principal.organizationId },
      _count: { _all: true },
    }),
  ]);
  const countByType = new Map(grouped.map((g) => [g.type, g._count._all]));
  const latestByType = new Map(
    latestRows.filter((r): r is NonNullable<typeof r> => r !== null).map((r) => [r.type, r]),
  );
  const summary: ConsentSummaryRow[] = CONSENT_TYPES.map((type) => {
    const newest = latestByType.get(type);
    return {
      type,
      current: newest ? (newest.status as "granted" | "withdrawn") : null,
      since: newest ? newest.createdAt.toISOString() : null,
      policyVersion: newest ? newest.policyVersion : null,
      records: countByType.get(type) ?? 0,
    };
  });

  return { patientId, records, summary, enforced: false };
}
