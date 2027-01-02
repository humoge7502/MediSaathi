/**
 * Medication reconciliation (Phase Five C, tracker P5-27).
 *
 * A patient's *reported* medicines (what the patient / a caregiver / a
 * clinician says they actually take) and a read-only summary comparing those
 * names with the active plan's medicines: which reported names match a plan
 * medicine by brand or molecule text, and which plan medicines no reported name
 * mentions.
 *
 * It is a text comparison over recorded strings. It makes no clinical
 * judgement, changes no plan, and its "match" is not a bioequivalence claim.
 * Organisation-scoped; clinical roles only; audit rows carry ids only.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export class ReconciliationError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ReconciliationError";
    this.status = status;
  }
}

export const REPORTED_SOURCES = ["patient_report", "caregiver_report", "clinician_note"] as const;
export const MAX_REPORTED_NAME = 120;
export const MAX_REPORTED_TEXT = 60;

const PATIENT_ID_RE = /^[a-z0-9]{20,36}$/i;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export interface ReportedMedicationView {
  id: string;
  name: string;
  doseText: string;
  frequencyText: string;
  source: string;
  recordedById: string | null;
  recordedByRole: string | null;
  createdAt: string;
  matchedMedicationId: string | null;
}

export interface PlanMedicationView {
  medicationId: string;
  brand: string;
  molecule: string;
}

export interface ReconciliationSummary {
  patientId: string;
  reported: ReportedMedicationView[];
  onPlanNotReported: PlanMedicationView[];
  counts: {
    reported: number;
    matched: number;
    unmatchedReported: number;
    onPlanNotReported: number;
    activePlanMedications: number;
  };
}

function requireClinical(principal: Principal): void {
  if (!roleAllows(principal.role, "clinical_write")) {
    throw new ReconciliationError("forbidden for this role", 403);
  }
}

async function patientInOrg(principal: Principal, patientId: unknown): Promise<string> {
  const id = typeof patientId === "string" ? patientId : "";
  if (!PATIENT_ID_RE.test(id)) throw new ReconciliationError("patientId is required", 400);
  const patient = await db.patient.findFirst({
    where: { id, organizationId: principal.organizationId },
    select: { id: true },
  });
  if (!patient) throw new ReconciliationError("Patient not found", 404);
  return patient.id;
}

function cleanText(raw: unknown, what: string, max: number, required: boolean): string {
  if (raw === undefined || raw === null) {
    if (required) throw new ReconciliationError(`${what} is required`, 400);
    return "";
  }
  if (typeof raw !== "string") throw new ReconciliationError(`${what} must be text`, 400);
  const text = raw.trim();
  if (required && !text) throw new ReconciliationError(`${what} is required`, 400);
  if (text.length > max) throw new ReconciliationError(`${what} is too long (max ${max} characters)`, 400);
  if (CONTROL_CHARS.test(text)) throw new ReconciliationError(`${what} contains control characters`, 400);
  return text;
}

/** Lower-cased, whitespace-collapsed comparison key. */
export function nameKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Whether a reported name mentions a medicine's molecule or brand text. */
export function reportedMentions(reportedName: string, med: { brand: string; molecule: string }): boolean {
  const key = nameKey(reportedName);
  const molecule = nameKey(med.molecule);
  const brand = nameKey(med.brand);
  if (molecule.length >= 3 && key.includes(molecule)) return true;
  if (brand.length >= 3 && key.includes(brand)) return true;
  return false;
}

interface ReportedRow {
  id: string;
  name: string;
  doseText: string;
  frequencyText: string;
  source: string;
  recordedById: string | null;
  createdAt: Date;
}

async function viewFor(rows: ReportedRow[], organizationId: string): Promise<Map<string, string | null>> {
  const ids = [...new Set(rows.map((r) => r.recordedById).filter((id): id is string => id !== null))];
  const users = ids.length
    ? await db.user.findMany({ where: { id: { in: ids }, organizationId }, select: { id: true, role: true } })
    : [];
  return new Map(users.map((u) => [u.id, u.role]));
}

/** Record a patient-reported medicine. */
export async function addReportedMedication(
  principal: Principal,
  input: { patientId?: unknown; name?: unknown; doseText?: unknown; frequencyText?: unknown; source?: unknown },
): Promise<{ reported: ReportedMedicationView }> {
  requireClinical(principal);
  const patientId = await patientInOrg(principal, input.patientId);
  const name = cleanText(input.name, "name", MAX_REPORTED_NAME, true);
  const doseText = cleanText(input.doseText, "doseText", MAX_REPORTED_TEXT, false);
  const frequencyText = cleanText(input.frequencyText, "frequencyText", MAX_REPORTED_TEXT, false);
  let source = "patient_report";
  if (input.source !== undefined && input.source !== null && input.source !== "") {
    if (typeof input.source !== "string" || !(REPORTED_SOURCES as readonly string[]).includes(input.source)) {
      throw new ReconciliationError("source must be patient_report, caregiver_report or clinician_note", 400);
    }
    source = input.source;
  }

  const row = await db.reportedMedication.create({
    data: {
      organizationId: principal.organizationId,
      patientId,
      name,
      doseText,
      frequencyText,
      source,
      recordedById: principal.userId ?? null,
    },
    select: {
      id: true,
      name: true,
      doseText: true,
      frequencyText: true,
      source: true,
      recordedById: true,
      createdAt: true,
    },
  });
  await audit(
    "reconciliation.reported_added",
    { reportedId: row.id, patientId },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  const roles = await viewFor([row], principal.organizationId);
  return {
    reported: {
      ...row,
      createdAt: row.createdAt.toISOString(),
      recordedByRole: row.recordedById ? (roles.get(row.recordedById) ?? null) : null,
      matchedMedicationId: null,
    },
  };
}

/** Read the active reported list plus the comparison against active plan medicines. */
export async function reconciliationSummary(
  principal: Principal,
  input: { patientId?: unknown },
): Promise<ReconciliationSummary> {
  requireClinical(principal);
  const patientId = await patientInOrg(principal, input.patientId);

  const [rows, meds] = await Promise.all([
    db.reportedMedication.findMany({
      where: { patientId, organizationId: principal.organizationId, removedAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        name: true,
        doseText: true,
        frequencyText: true,
        source: true,
        recordedById: true,
        createdAt: true,
      },
    }),
    db.medication.findMany({
      where: { plan: { patientId, status: "active" } },
      select: { id: true, brand: true, molecule: true },
    }),
  ]);

  const roles = await viewFor(rows, principal.organizationId);
  const matchedMedIds = new Set<string>();
  const reported: ReportedMedicationView[] = rows.map((row) => {
    // One reported string can mention several plan medicines (a combination
    // typed as one name), so every match counts as mentioned; the first is the
    // row's primary link.
    const matches = meds.filter((m) => reportedMentions(row.name, m));
    for (const m of matches) matchedMedIds.add(m.id);
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      recordedByRole: row.recordedById ? (roles.get(row.recordedById) ?? null) : null,
      matchedMedicationId: matches[0]?.id ?? null,
    };
  });
  const onPlanNotReported: PlanMedicationView[] = meds
    .filter((m) => !matchedMedIds.has(m.id))
    .map((m) => ({ medicationId: m.id, brand: m.brand, molecule: m.molecule }));

  return {
    patientId,
    reported,
    onPlanNotReported,
    counts: {
      reported: reported.length,
      matched: reported.filter((r) => r.matchedMedicationId !== null).length,
      unmatchedReported: reported.filter((r) => r.matchedMedicationId === null).length,
      onPlanNotReported: onPlanNotReported.length,
      activePlanMedications: meds.length,
    },
  };
}

/** Soft-remove a reported medicine (sets `removedAt`); a second removal is 409. */
export async function removeReportedMedication(
  principal: Principal,
  input: { id?: unknown },
): Promise<{ reportedId: string; patientId: string; removedAt: string }> {
  requireClinical(principal);
  const id = typeof input.id === "string" ? input.id : "";
  if (!id || id.length > 64) throw new ReconciliationError("id is required", 400);
  const row = await db.reportedMedication.findFirst({
    where: { id, organizationId: principal.organizationId },
    select: { id: true, patientId: true, removedAt: true },
  });
  if (!row) throw new ReconciliationError("Reported medicine not found", 404);
  if (row.removedAt !== null) throw new ReconciliationError("reported medicine is already removed", 409);
  const removedAt = new Date();
  await db.reportedMedication.update({ where: { id: row.id }, data: { removedAt } });
  await audit(
    "reconciliation.reported_removed",
    { reportedId: row.id, patientId: row.patientId },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  return { reportedId: row.id, patientId: row.patientId, removedAt: removedAt.toISOString() };
}
