import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { assignQueueItem } from "@/lib/queue-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/queue/assign — assign (or unassign, with `assigneeId: null`) a
 * pending confirm-queue item to a clinical reviewer of the caller's own
 * organisation.
 *
 * Capability: clinical_write (the same reviewers who may resolve a field).
 * Body: { prescriptionId, fieldIndex, assigneeId: string | null }.
 * Does NOT resolve the field: state stays pending and the plan stays blocked.
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;

  let body: { prescriptionId?: unknown; fieldIndex?: unknown; assigneeId?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const result = await assignQueueItem(gate, {
    prescriptionId: input.prescriptionId,
    fieldIndex: input.fieldIndex,
    assigneeId: input.assigneeId === undefined ? null : input.assigneeId,
  });
  if (!result.ok) return fail(result.error, result.status);
  return ok({ assignedToId: result.assignedToId });
}
