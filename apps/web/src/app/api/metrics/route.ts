import { db } from "@/lib/db";
import { ok } from "@/lib/api-helpers";
import { guardWith, isRefusal } from "@/lib/auth-gate";
import { SNAPSHOT } from "@/lib/safety/dataset";
import { INTERACTIONS, CONTRAINDICATIONS, BRANDS } from "@/lib/safety/dataset";
import { runSafetyPlane } from "@/lib/safety/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/metrics — telemetry for the hero counter and judge walkthrough.
 *
 *  SCOPED (SEC-002). Every number here was a deployment-wide aggregate: the
 *  counter keys came from an unfiltered `metric.findMany`, and the five counts
 *  below had no `where` clause at all. On a two-clinic instance the hero
 *  counter on clinic A's landing page reported clinic B's verifications, plan
 *  starts and escalation events — an aggregate leak is still a leak, and the
 *  number of another organisation's escalation events is health information
 *  about its patients.
 *
 *  Both halves now name the caller's organisation: the counters by their
 *  composite key, the counts by the organisation on the owning patient. The
 *  relation filter is deliberately `patient: { organizationId }` rather than a
 *  `patientId` list, so a prescription with a NULL `patientId` (the SEC-003
 *  unclaimed state) is excluded instead of matching. Counting unclaimed rows as
 *  somebody's would be the same wildcard the scope predicate stopped using.
 */
export async function GET() {
  // SEC-001: per-organisation counters. Authenticate before reading them.
  const principal = await guardWith("read");
  if (isRefusal(principal)) return principal;

  const metrics = await db.metric.findMany({
    where: { organizationId: principal.organizationId },
  });
  const map: Record<string, number> = {};
  for (const m of metrics) map[m.key] = m.value;

  const org = principal.organizationId;
  const [prescriptions, plans, events, queuePending, queueResolved] = await Promise.all([
    db.prescription.count({ where: { patient: { organizationId: org } } }),
    db.therapyPlan.count({ where: { patient: { organizationId: org } } }),
    db.escalationEvent.count({ where: { patient: { organizationId: org } } }),
    db.confirmQueueItem.count({
      where: { state: "pending", prescription: { patient: { organizationId: org } } },
    }),
    db.confirmQueueItem.count({
      where: { state: { in: ["confirmed", "rejected"] }, prescription: { patient: { organizationId: org } } },
    }),
  ]);

  return ok({
    verifications: map.verifications ?? 0,
    refusals: map.refusals ?? 0,
    findingsRaised: map.findings_raised ?? 0,
    plansStarted: map.plans_started ?? 0,
    prescriptions,
    plans,
    escalationEvents: events,
    // Gate-law telemetry (MED-003): queue burden vs. resolved automation.
    confirmQueuePending: queuePending,
    confirmQueueResolved: queueResolved,
    queueResolutionRate:
      queuePending + queueResolved > 0
        ? Math.round((queueResolved / (queuePending + queueResolved)) * 1000) / 1000
        : null,
    dataset: {
      snapshot: SNAPSHOT,
      brands: BRANDS.length,
      interactions: INTERACTIONS.length,
      contraindications: CONTRAINDICATIONS.length,
    },
    pipeline: {
      // Engine-side latency measured on THIS request (deterministic plane;
      // zero network), complementing the API tier's /slo endpoint.
      engineMs: runSafetyPlane({
        rawLines: ["Dolo 650 mg TDS 5 days"],
        contexts: [],
        skipGate: true,
      }).engineMs,
    },
  });
}
