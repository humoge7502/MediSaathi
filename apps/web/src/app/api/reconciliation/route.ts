import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import {
  addReportedMedication,
  ReconciliationError,
  reconciliationSummary,
} from "@/lib/reconciliation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/reconciliation?patientId=… — the active reported-medicine list plus
 * the comparison against the active plan's medicines. Clinical roles only.
 */
export async function GET(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  try {
    const patientId = new URL(req.url).searchParams.get("patientId");
    const summary = await reconciliationSummary(gate, { patientId });
    return ok({ ...summary });
  } catch (e) {
    if (e instanceof ReconciliationError) return fail(e.message, e.status);
    return fail("Reconciliation unavailable", 503);
  }
}

/**
 * POST /api/reconciliation — record a patient-reported medicine.
 * Body: { patientId, name, doseText?, frequencyText?, source? }.
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: {
    patientId?: unknown;
    name?: unknown;
    doseText?: unknown;
    frequencyText?: unknown;
    source?: unknown;
  };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const { reported } = await addReportedMedication(gate, input);
    return ok({ reported });
  } catch (e) {
    if (e instanceof ReconciliationError) return fail(e.message, e.status);
    return fail("Could not record the reported medicine", 503);
  }
}
