/**
 * Medication history (Phase Five C, tracker P5-29).
 *
 * A patient's therapy plans — active, completed and archived — with each
 * plan's medicines and the dose counts recorded against them. Read-only:
 * nothing here starts, stops or changes a plan, and a dose count is what the
 * Dose rows say, not an adherence percentage.
 *
 * Organisation-scoped from the principal; clinical roles only; a foreign or
 * missing patient is one 404.
 */
import { db } from "@/lib/db";
import { roleAllows } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export class MedicationHistoryError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "MedicationHistoryError";
    this.status = status;
  }
}

export const MAX_HISTORY_PLANS = 100;
const PATIENT_ID_RE = /^[a-z0-9]{20,36}$/i;
const DOSE_STATUSES = ["pending", "taken", "skipped", "missed"] as const;

export interface DoseCounts {
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  pending: number;
}

export interface MedicationHistoryItem {
  medicationId: string;
  brand: string;
  molecule: string;
  atcClass: string;
  doseMg: number;
  frequencyCode: string;
  times: string[];
  durationDays: number;
  instructions: string;
  doseCounts: DoseCounts;
}

export interface PlanHistoryEntry {
  planId: string;
  status: string;
  label: string;
  createdAt: string;
  prescriptionId: string | null;
  medications: MedicationHistoryItem[];
}

export interface MedicationHistory {
  patientId: string;
  plans: PlanHistoryEntry[];
  totals: { plans: number; medications: number; doses: number };
}

function requireClinical(principal: Principal): void {
  if (!roleAllows(principal.role, "clinical_write")) {
    throw new MedicationHistoryError("forbidden for this role", 403);
  }
}

/** Parse the stored HH:MM array; malformed JSON or non-strings become []. */
export function parseTimes(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((t): t is string => typeof t === "string");
  } catch {
    return [];
  }
}

function emptyCounts(): DoseCounts {
  return { total: 0, taken: 0, skipped: 0, missed: 0, pending: 0 };
}

export async function medicationHistory(
  principal: Principal,
  input: { patientId?: unknown },
): Promise<MedicationHistory> {
  requireClinical(principal);
  const patientId = typeof input.patientId === "string" ? input.patientId : "";
  if (!PATIENT_ID_RE.test(patientId)) throw new MedicationHistoryError("patientId is required", 400);
  const patient = await db.patient.findFirst({
    where: { id: patientId, organizationId: principal.organizationId },
    select: { id: true },
  });
  if (!patient) throw new MedicationHistoryError("Patient not found", 404);

  const plans = await db.therapyPlan.findMany({
    where: { patientId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_HISTORY_PLANS,
    select: {
      id: true,
      status: true,
      label: true,
      createdAt: true,
      prescriptionId: true,
      medications: {
        orderBy: [{ brand: "asc" }, { id: "asc" }],
        select: {
          id: true,
          brand: true,
          molecule: true,
          atcClass: true,
          doseMg: true,
          frequencyCode: true,
          timesJson: true,
          durationDays: true,
          instructions: true,
        },
      },
    },
  });

  const medIds = plans.flatMap((p) => p.medications.map((m) => m.id));
  const groups = medIds.length
    ? await db.dose.groupBy({
        by: ["medicationId", "status"],
        where: { medicationId: { in: medIds } },
        _count: { _all: true },
      })
    : [];
  const counts = new Map<string, DoseCounts>();
  for (const g of groups) {
    const entry = counts.get(g.medicationId) ?? emptyCounts();
    const n = g._count._all;
    entry.total += n;
    if ((DOSE_STATUSES as readonly string[]).includes(g.status)) {
      entry[g.status as (typeof DOSE_STATUSES)[number]] += n;
    }
    counts.set(g.medicationId, entry);
  }

  let medicationCount = 0;
  let doseCount = 0;
  const entries: PlanHistoryEntry[] = plans.map((plan) => ({
    planId: plan.id,
    status: plan.status,
    label: plan.label,
    createdAt: plan.createdAt.toISOString(),
    prescriptionId: plan.prescriptionId,
    medications: plan.medications.map((med) => {
      const c = counts.get(med.id) ?? emptyCounts();
      medicationCount += 1;
      doseCount += c.total;
      return {
        medicationId: med.id,
        brand: med.brand,
        molecule: med.molecule,
        atcClass: med.atcClass,
        doseMg: med.doseMg,
        frequencyCode: med.frequencyCode,
        times: parseTimes(med.timesJson),
        durationDays: med.durationDays,
        instructions: med.instructions,
        doseCounts: c,
      };
    }),
  }));

  return {
    patientId,
    plans: entries,
    totals: { plans: entries.length, medications: medicationCount, doses: doseCount },
  };
}
