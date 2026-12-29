import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { setQueueEscalation } from "@/lib/queue-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/queue/escalate — flag a pending queue item for escalation with a
 * reason, or clear the flag. This is a review-workflow flag only: it never
 * changes queue state, assignment, verdict or plan access.
 * Body: { prescriptionId, fieldIndex, escalated: boolean, reason?: string }
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: { prescriptionId?: unknown; fieldIndex?: unknown; escalated?: unknown; reason?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const result = await setQueueEscalation(gate, {
      prescriptionId: input.prescriptionId,
      fieldIndex: input.fieldIndex,
      escalated: input.escalated,
      reason: input.reason,
    });
    if (!result.ok) return fail(result.error, result.status);
    return ok({ escalation: result.escalation });
  } catch {
    return fail("Could not update the escalation flag", 500);
  }
}
