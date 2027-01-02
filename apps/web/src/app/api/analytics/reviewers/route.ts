import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { getReviewerWorkload } from "@/lib/org-analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/analytics/reviewers?days=N — admin-only reviewer workload for the
 * caller's organisation. Returns aggregate assigned-open and resolved-in-window
 * counts by clinical reviewer, plus unassigned open work; no patient rows.
 */
export async function GET(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;

  const rawDays = new URL(req.url).searchParams.get("days");
  const days = rawDays === null ? undefined : Number(rawDays);
  try {
    const workload = await getReviewerWorkload(gate.organizationId, { days });
    return ok({ workload });
  } catch {
    return fail("Reviewer workload unavailable", 503);
  }
}
