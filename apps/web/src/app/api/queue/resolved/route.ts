import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { listResolvedQueueRecords } from "@/lib/queue-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/queue/resolved — served-patient-scoped, read-only resolved-review
 * records derived from terminal queue rows and their resolution transitions.
 */
export async function GET() {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;
  try {
    const result = await listResolvedQueueRecords(gate);
    return ok(result);
  } catch {
    return fail("Could not load resolved reviews", 500);
  }
}
