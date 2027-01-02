import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { ConsentError, listConsents, recordConsent } from "@/lib/consents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/consents?patientId=... — append-only consent history for one patient
 * of the caller's organisation plus the current state per type. Clinical roles
 * only. `enforced: false` is always returned: no workflow consults these rows.
 */
export async function GET(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  const patientId = new URL(req.url).searchParams.get("patientId");
  try {
    const result = await listConsents(gate, patientId);
    return ok({ ...result });
  } catch (e) {
    if (e instanceof ConsentError) return fail(e.message, e.status);
    return fail("consents unavailable", 503);
  }
}

/**
 * POST /api/consents — record one consent decision.
 * Body: { patientId, type, status, policyVersion, note? }.
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: {
    patientId?: unknown;
    type?: unknown;
    status?: unknown;
    policyVersion?: unknown;
    note?: unknown;
  };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const { consent } = await recordConsent(gate, input);
    return ok({ consent });
  } catch (e) {
    if (e instanceof ConsentError) return fail(e.message, e.status);
    return fail("Could not record the consent", 503);
  }
}
