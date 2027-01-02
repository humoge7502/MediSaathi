import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { medicationHistory, MedicationHistoryError } from "@/lib/medication-history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/patients/history?patientId=… — the patient's therapy plans with
 * their medicines and dose counts (newest first). Clinical roles only (P5-29).
 */
export async function GET(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  try {
    const patientId = new URL(req.url).searchParams.get("patientId");
    const history = await medicationHistory(gate, { patientId });
    return ok({ ...history });
  } catch (e) {
    if (e instanceof MedicationHistoryError) return fail(e.message, e.status);
    return fail("Medication history unavailable", 503);
  }
}
