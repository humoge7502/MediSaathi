"use client";

/**
 * Organisation operations panel — the UI for `/api/analytics/org` (P5-3).
 *
 * This is deliberately an aggregate view: it renders only counts and turn-
 * around statistics for the caller's organisation, never patient identifiers.
 * The reads use the existing `read` capability; failures show an explicit
 * unavailable state rather than inventing zeros.
 */

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { BranchAnalytics, OrgAnalytics } from "@/lib/org-analytics";
import { Skeleton, SkeletonCard } from "@/components/ui/skeleton";

export function OrgAnalyticsPanel({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<OrgAnalytics | null>(null);
  const [failed, setFailed] = useState(false);
  const [branchData, setBranchData] = useState<BranchAnalytics | null>(null);
  const [branchesFailed, setBranchesFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    api<{ analytics: OrgAnalytics }>("/api/analytics/org?days=30")
      .then((payload) => {
        if (!alive) return;
        setData(payload.analytics);
        setFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        setData(null);
        setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    let alive = true;
    api<{ analytics: BranchAnalytics }>("/api/analytics/branches?days=30")
      .then((payload) => {
        if (!alive) return;
        setBranchData(payload.analytics);
        setBranchesFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        setBranchData(null);
        setBranchesFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  if (failed) {
    return (
      <section aria-labelledby="org-operations-heading" className="space-y-2">
        <h2 id="org-operations-heading" className="vy-eyebrow">
          Organisation operations
        </h2>
        <p className="text-sm text-muted-foreground">
          Organisation analytics are unavailable right now. Reload or try again after the next refresh.
        </p>
      </section>
    );
  }

  if (!data) {
    return (
      <section aria-labelledby="org-operations-heading" aria-busy="true" className="space-y-4">
        <div>
          <h2 id="org-operations-heading" className="vy-eyebrow">
            Organisation operations
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Last 30 days · aggregate counts, no patient identifiers.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <SkeletonCard key={i} className="space-y-2.5">
              <Skeleton className="h-2.5 w-24" />
              <Skeleton className="h-8 w-14" />
              <Skeleton className="h-3 w-28" />
            </SkeletonCard>
          ))}
        </div>
      </section>
    );
  }

  const { review, prescriptions, followUp, followUps, reconciliation } = data;
  const turnaround = review.turnaround;

  return (
    <section aria-labelledby="org-operations-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="org-operations-heading" className="vy-eyebrow">
            Organisation operations
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Last {data.windowDays} days · aggregate counts for your organisation, no patient identifiers.
          </p>
        </div>
        <a
          href={`/api/analytics/org/export?days=${data.windowDays}`}
          className="rounded-full border px-4 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ring)]"
        >
          Download CSV
        </a>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OrgKPI
          label="Open reviews"
          value={String(review.open)}
          sub={`${review.assignedOpen} assigned · ${review.escalatedOpen} escalated`}
        />
        <OrgKPI
          label="Resolved"
          value={String(review.resolvedInWindow)}
          sub={`${review.confirmedInWindow} confirmed · ${review.rejectedInWindow} rejected`}
        />
        <OrgKPI
          label="Median turnaround"
          value={formatDuration(turnaround.medianMs)}
          sub={
            turnaround.samples > 0
              ? `${turnaround.samples} samples · p90 ${formatDuration(turnaround.p90Ms)}`
              : "No resolved samples"
          }
        />
        <OrgKPI
          label="Prescriptions"
          value={String(prescriptions.totalInWindow)}
          sub="in this window"
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="vy-hairline-card p-5">
          <h3 className="vy-eyebrow">Follow-up workload</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <StatRow label="Active plans" value={followUp.activePlans} />
            <StatRow label="Alerts in window" value={followUp.alertsInWindow} />
            <StatRow label="Unacknowledged alerts" value={followUp.alertsUnacknowledgedInWindow} />
            <StatRow label="Open follow-ups" value={followUps.open} />
            <StatRow label="Overdue follow-ups" value={followUps.overdueOpen} />
            <StatRow label="Follow-ups done in window" value={followUps.doneInWindow} />
            <StatRow label="Follow-ups cancelled in window" value={followUps.cancelledInWindow} />
            <StatRow label="Reported medicines (active)" value={reconciliation.reportedActive} />
            <StatRow label="Reported added in window" value={reconciliation.reportedAddedInWindow} />
            <StatRow label="Reported removed in window" value={reconciliation.reportedRemovedInWindow} />
          </dl>
        </div>

        <div className="vy-hairline-card p-5">
          <h3 className="vy-eyebrow">Prescription verdicts</h3>
          {prescriptions.byVerdict.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No prescriptions in this window.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {prescriptions.byVerdict.map((row) => (
                <li key={row.verdict} className="flex items-center justify-between gap-3">
                  <span>{label(row.verdict)}</span>
                  <span className="vy-numeral text-muted-foreground">{row.count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="vy-hairline-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="vy-eyebrow">Branch operations</h3>
          <a
            href="/api/analytics/branches/export?days=30"
            className="rounded-full border px-4 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ring)]"
          >
            Download branch CSV
          </a>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Patients, open reviews and resolved reviews by the branch a patient is assigned to. Aggregate
          counts only — no patient identifiers.
        </p>
        {branchesFailed ? (
          <p className="mt-3 text-sm text-muted-foreground">Branch analytics are unavailable right now.</p>
        ) : branchData === null ? (
          <div className="mt-3 space-y-2" aria-busy="true">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ) : (
          <>
            {branchData.branches.length === 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                No branches defined yet. Patients without a branch are counted as unassigned.
              </p>
            )}
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs" aria-label="Branch operations counts">
                <thead>
                  <tr className="border-b">
                    <th scope="col" className="py-1.5 pr-3 font-medium">Branch</th>
                    <th scope="col" className="py-1.5 pr-3 font-medium">Patients</th>
                    <th scope="col" className="py-1.5 pr-3 font-medium">Open</th>
                    <th scope="col" className="py-1.5 pr-3 font-medium">Escalated</th>
                    <th scope="col" className="py-1.5 pr-3 font-medium">Resolved</th>
                    <th scope="col" className="py-1.5 font-medium">Median turnaround</th>
                  </tr>
                </thead>
                <tbody>
                  {branchData.branches.map((branch) => (
                    <tr key={branch.branchId} className="border-b last:border-0">
                      <td className="py-1.5 pr-3">{branch.name}</td>
                      <td className="vy-numeral py-1.5 pr-3">{branch.patients}</td>
                      <td className="vy-numeral py-1.5 pr-3">{branch.openReviews}</td>
                      <td className="vy-numeral py-1.5 pr-3">{branch.escalatedOpen}</td>
                      <td className="vy-numeral py-1.5 pr-3">{branch.resolvedInWindow}</td>
                      <td className="vy-numeral py-1.5">{formatDuration(branch.turnaround.medianMs)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="py-1.5 pr-3">Unassigned</td>
                    <td className="vy-numeral py-1.5 pr-3">{branchData.unassigned.patients}</td>
                    <td className="vy-numeral py-1.5 pr-3">{branchData.unassigned.openReviews}</td>
                    <td className="vy-numeral py-1.5 pr-3">{branchData.unassigned.escalatedOpen}</td>
                    <td className="vy-numeral py-1.5 pr-3">{branchData.unassigned.resolvedInWindow}</td>
                    <td className="vy-numeral py-1.5">—</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function OrgKPI({ label: heading, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="vy-hairline-card p-5">
      <p className="vy-eyebrow">{heading}</p>
      <p className="vy-numeral vy-serif mt-2 text-4xl">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

function StatRow({ label: name, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt>{name}</dt>
      <dd className="vy-numeral text-muted-foreground">{value}</dd>
    </div>
  );
}

/** Turnaround is a duration, not a timestamp; null means no resolved sample. */
function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  if (ms < 60_000) return "<1m";
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = minutes / 60;
  if (hours < 48) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

function label(raw: string): string {
  return raw.replace(/_/g, " ");
}
