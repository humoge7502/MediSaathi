import { guardWith, isRefusal } from "@/lib/auth-gate";
import { audit, fail } from "@/lib/api-helpers";
import { getOrgAnalytics, orgAnalyticsCsv } from "@/lib/org-analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/analytics/org/export?days=N — downloadable aggregate CSV for the
 * caller's organisation. Same `read` capability and org scope as the JSON
 * report; no patient identifiers, review reasons or staff identities.
 */
export async function GET(req: Request) {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;

  const rawDays = new URL(req.url).searchParams.get("days");
  const days = rawDays === null ? undefined : Number(rawDays);
  try {
    const analytics = await getOrgAnalytics(gate.organizationId, { days });
    const csv = orgAnalyticsCsv(analytics);
    await audit(
      "analytics.org_exported",
      { windowDays: analytics.windowDays, format: "csv" },
      { organizationId: gate.organizationId, actorId: gate.userId },
    );
    const safeOrg = gate.organizationId.replace(/[^A-Za-z0-9_-]/g, "_");
    return new Response(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="org-analytics-${safeOrg}.csv"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return fail("Organisation analytics unavailable", 503);
  }
}
