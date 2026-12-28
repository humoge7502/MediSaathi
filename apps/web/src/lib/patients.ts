/**
 * Multi-patient registry for an organisation (Phase Five C, first slice).
 *
 * The active patient is selected with an HttpOnly cookie (`medisaathi_patient`)
 * and `scopeFor()` re-verifies that patient belongs to the caller's
 * organisation on every request. This module is the write/list surface:
 * admin/clinician/reviewer only, always organisation-scoped from the principal,
 * never from a caller-supplied organisation id.
 *
 * Patient registration here is an operational record (name/age/sex/contexts).
 * Consent records and per-patient staff assignment are not modelled yet and
 * remain governance work; no claim is made that creating a row is consent.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import { CONTEXT_LABELS } from "@/lib/client";
import { scopeFor, type Principal } from "@/lib/session";

export class PatientError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "PatientError";
    this.status = status;
  }
}

const PATIENT_ID_RE = /^[a-z0-9]{20,36}$/i;
const SEX_VALUES = new Set(["female", "male", "other", ""]);
const CONTEXT_CODES = new Set(CONTEXT_LABELS.map((c) => c.code));

export interface PatientView {
  id: string;
  name: string;
  ageYears: number | null;
  sex: string | null;
  contexts: string[];
  active: boolean;
  createdAt: string;
}

function requireClinical(principal: Principal): void {
  if (!roleAllows(principal.role, "clinical_write")) {
    throw new PatientError("forbidden for this role", 403);
  }
}

export async function listPatients(principal: Principal): Promise<{
  patients: PatientView[];
  activePatientId: string | null;
}> {
  requireClinical(principal);
  const active = await scopeFor(principal);
  const rows = await db.patient.findMany({
    where: { organizationId: principal.organizationId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, ageYears: true, sex: true, contexts: true, createdAt: true },
  });
  return {
    activePatientId: active?.id ?? null,
    patients: rows.map((row) => ({
      id: row.id,
      name: row.name,
      ageYears: row.ageYears,
      sex: row.sex,
      contexts: row.contexts.split(",").map((s) => s.trim()).filter(Boolean),
      active: row.id === active?.id,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function createPatient(
  principal: Principal,
  input: { name?: unknown; ageYears?: unknown; sex?: unknown; contexts?: unknown },
): Promise<PatientView> {
  requireClinical(principal);
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length < 1 || name.length > 120) {
    throw new PatientError("Patient name is required (max 120 characters)", 400);
  }
  let ageYears: number | null = null;
  if (input.ageYears !== undefined && input.ageYears !== null && input.ageYears !== "") {
    const age = typeof input.ageYears === "number" ? input.ageYears : Number(input.ageYears);
    if (!Number.isInteger(age) || age < 0 || age > 120) {
      throw new PatientError("Age must be a whole number between 0 and 120", 400);
    }
    ageYears = age;
  }
  const sex = typeof input.sex === "string" ? input.sex.trim().toLowerCase() : "";
  if (!SEX_VALUES.has(sex)) {
    throw new PatientError("Sex must be female, male, other, or blank", 400);
  }
  const contexts: string[] = [];
  if (input.contexts !== undefined) {
    if (!Array.isArray(input.contexts)) throw new PatientError("contexts must be an array", 400);
    for (const raw of input.contexts) {
      if (typeof raw !== "string" || !CONTEXT_CODES.has(raw)) {
        throw new PatientError("One or more patient contexts are not recognised", 400);
      }
      if (!contexts.includes(raw)) contexts.push(raw);
    }
  }

  const row = await db.patient.create({
    data: {
      organizationId: principal.organizationId,
      name,
      ageYears,
      sex: sex || null,
      contexts: contexts.join(","),
    },
    select: { id: true, name: true, ageYears: true, sex: true, contexts: true, createdAt: true },
  });
  await audit("patient.created", { patientId: row.id, contextCount: contexts.length }, {
    organizationId: principal.organizationId,
    actorId: principal.userId,
  });
  return {
    id: row.id,
    name: row.name,
    ageYears: row.ageYears,
    sex: row.sex,
    contexts,
    active: false,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function selectPatient(
  principal: Principal,
  input: { patientId?: unknown },
): Promise<{ id: string; name: string }> {
  requireClinical(principal);
  const patientId = typeof input.patientId === "string" ? input.patientId : "";
  if (!PATIENT_ID_RE.test(patientId)) throw new PatientError("patientId is required", 400);
  const patient = await db.patient.findFirst({
    where: { id: patientId, organizationId: principal.organizationId },
    select: { id: true, name: true },
  });
  if (!patient) throw new PatientError("Patient not found", 404);
  await audit("patient.selected", { patientId: patient.id }, {
    organizationId: principal.organizationId,
    actorId: principal.userId,
  });
  return patient;
}
