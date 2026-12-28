import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { getOrgAnalytics } from "@/lib/org-analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/analytics/org?days=N — organisation-level operational analytics
 * (review queue, turnaround, prescription verdict counts, follow-up status).
 *
 * Capability: read (aggregate counts only — no patient identifiers are
 * returned). The organisation comes from the authenticated principal. `days`
 * defaults to 30 and is clamped to 1..365; non-numeric input falls back to the
 * default rather than erroring.
 */
export async function GET(req: Request) {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;

  const rawDays = new URL(req.url).searchParams.get("days");
  const days = rawDays === null ? undefined : Number(rawDays);
  try {
    const analytics = await getOrgAnalytics(gate.organizationId, { days });
    return ok({ analytics });
  } catch {
    return fail("Organisation analytics unavailable", 503);
  }
}
