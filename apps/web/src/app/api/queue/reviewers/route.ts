import { guardWith, isRefusal } from "@/lib/auth-gate";
import { ok } from "@/lib/api-helpers";
import { listAssignableReviewers } from "@/lib/queue-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/queue/reviewers — users of the caller's organisation who hold the
 * clinical_write capability and can be assigned a queue item.
 *
 * Capability: clinical_write (viewers/caregivers cannot enumerate staff).
 * Returns id, email and role — never a password hash or session data.
 */
export async function GET() {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  const reviewers = await listAssignableReviewers(gate);
  return ok({ reviewers, count: reviewers.length });
}
