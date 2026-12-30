import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { assignPatientToBranch, OrgBranchError } from "@/lib/org-branches";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/org/branches/patients — set or clear a patient's branch (admin).
 * Body: { patientId, branchId | null }. Both ids must belong to the caller's
 * organisation; foreign or missing ids are a single 404.
 */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  let body: { patientId?: unknown; branchId?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    return ok({
      assignment: await assignPatientToBranch(gate, {
        patientId: input.patientId,
        branchId: input.branchId,
      }),
    });
  } catch (e) {
    if (e instanceof OrgBranchError) return fail(e.message, e.status);
    return fail("Could not assign the patient's branch", 500);
  }
}
