import { cookies } from "next/headers";
import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { PatientError, selectPatient } from "@/lib/patients";
import { ACTIVE_PATIENT_COOKIE, SESSION_ABSOLUTE_MS } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/patients/select — choose the active patient for this browser.
 * Body: { patientId }. The id is verified against the caller's organisation;
 * the cookie is not an auth credential and is re-verified by scopeFor on every
 * request. clinical_write only (conservative until per-patient assignment).
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: { patientId?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const patient = await selectPatient(gate, { patientId: input.patientId });
    const jar = await cookies();
    jar.set(ACTIVE_PATIENT_COOKIE, patient.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Math.floor(SESSION_ABSOLUTE_MS / 1000),
    });
    return ok({ selected: patient.id, patient });
  } catch (e) {
    if (e instanceof PatientError) return fail(e.message, e.status);
    return fail("Could not select the patient", 503);
  }
}
