import { guardWith, isRefusal } from "@/lib/auth-gate";
import { audit, fail } from "@/lib/api-helpers";
import { getReviewerWorkload, reviewerWorkloadCsv } from "@/lib/org-analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/analytics/reviewers/export?days=N — admin-only CSV for the caller's
 * organisation's reviewer workload. Same admin capability, org scope and day
 * clamp as the workload JSON; staff rows only, no patient identifiers.
 */
export async function GET(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;

  const rawDays = new URL(req.url).searchParams.get("days");
  const days = rawDays === null ? undefined : Number(rawDays);
  try {
    const workload = await getReviewerWorkload(gate.organizationId, { days });
    const csv = reviewerWorkloadCsv(workload);
    await audit(
      "analytics.reviewer_workload_exported",
      { windowDays: workload.windowDays, format: "csv" },
      { organizationId: gate.organizationId, actorId: gate.userId },
    );
    const safeOrg = gate.organizationId.replace(/[^A-Za-z0-9_-]/g, "_");
    return new Response(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="reviewer-workload-${safeOrg}.csv"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return fail("Reviewer workload unavailable", 503);
  }
}
