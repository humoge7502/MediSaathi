import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { ReconciliationError, removeReportedMedication } from "@/lib/reconciliation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/reconciliation/remove — soft-remove a reported medicine.
 * Body: { id }.
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: { id?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const result = await removeReportedMedication(gate, input);
    return ok(result);
  } catch (e) {
    if (e instanceof ReconciliationError) return fail(e.message, e.status);
    return fail("Could not remove the reported medicine", 503);
  }
}
