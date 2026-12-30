import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { listEscalatedQueueRecords } from "@/lib/queue-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/queue/escalated — served-patient-scoped, read-only list of pending
 * queue items that carry an escalation flag (escalatedAt != null), newest
 * first. The flag is workflow state only: this read never changes queue state,
 * assignment, verdict or plan access.
 */
export async function GET() {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;
  try {
    const result = await listEscalatedQueueRecords(gate);
    return ok(result);
  } catch {
    return fail("Could not load escalated reviews", 500);
  }
}
