import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { getBranchAnalytics } from "@/lib/org-analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/analytics/branches?days=N — per-branch operational counts (patients,
 * open reviews, escalated, resolved in window, median turnaround) for the
 * caller's organisation, plus an `unassigned` bucket for patients with no
 * branch. Capability: read. Aggregate counts only — no patient identifiers.
 * `days` defaults to 30 and is clamped to 1..365.
 */
export async function GET(req: Request) {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;

  const rawDays = new URL(req.url).searchParams.get("days");
  const days = rawDays === null ? undefined : Number(rawDays);
  try {
    const analytics = await getBranchAnalytics(gate.organizationId, { days });
    return ok({ analytics });
  } catch {
    return fail("Branch analytics unavailable", 503);
  }
}
