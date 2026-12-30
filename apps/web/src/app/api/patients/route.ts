import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { createPatient, listPatients, PatientError, updatePatient } from "@/lib/patients";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/patients — patients in the caller's organisation + active id. */
export async function GET() {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  try {
    return ok(await listPatients(gate));
  } catch (e) {
    if (e instanceof PatientError) return fail(e.message, e.status);
    return fail("patients unavailable", 503);
  }
}

/** POST /api/patients — create a patient in the caller's organisation. */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: { name?: unknown; ageYears?: unknown; sex?: unknown; contexts?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const patient = await createPatient(gate, input);
    return ok({ patient });
  } catch (e) {
    if (e instanceof PatientError) return fail(e.message, e.status);
    return fail("Could not create the patient", 503);
  }
}

/**
 * PATCH /api/patients — edit a patient's operational record. Body:
 * { patientId, name?, ageYears?, sex?, contexts? }. Clinical roles only, scoped
 * to the caller's organisation; a field omitted is left unchanged.
 */
export async function PATCH(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: {
    patientId?: unknown;
    name?: unknown;
    ageYears?: unknown;
    sex?: unknown;
    contexts?: unknown;
  };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const patient = await updatePatient(gate, input);
    return ok({ patient });
  } catch (e) {
    if (e instanceof PatientError) return fail(e.message, e.status);
    return fail("Could not update the patient", 503);
  }
}
