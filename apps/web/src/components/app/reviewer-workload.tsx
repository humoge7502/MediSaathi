"use client";

/**
 * Admin-only operational workload panel (P5-3). Renders aggregate counts by
 * clinical reviewer for the caller's organisation; no patient identifiers,
 * review reasons or patient-level rows are returned or rendered.
 */

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { ReviewerWorkload } from "@/lib/org-analytics";
import { Skeleton } from "@/components/ui/skeleton";

export function ReviewerWorkloadPanel() {
  const [data, setData] = useState<ReviewerWorkload | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    api<{ workload: ReviewerWorkload }>("/api/analytics/reviewers?days=30")
      .then((payload) => {
        if (!alive) return;
        setData(payload.workload);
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
  }, []);

  if (failed) {
    return (
      <section aria-labelledby="reviewer-workload-heading" className="vy-hairline-card space-y-2 p-5">
        <h2 id="reviewer-workload-heading" className="vy-serif text-lg">
          Reviewer workload
        </h2>
        <p className="text-sm text-muted-foreground">
          Reviewer workload is unavailable or restricted to organisation admins.
        </p>
      </section>
    );
  }

  if (!data) {
    return (
      <section
        aria-labelledby="reviewer-workload-heading"
        aria-busy="true"
        className="vy-hairline-card space-y-4 p-5"
      >
        <div>
          <h2 id="reviewer-workload-heading" className="vy-serif text-lg">
            Reviewer workload
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Last 30 days · admin-only operational counts by clinical reviewer.
          </p>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-3 w-full" />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="reviewer-workload-heading" className="vy-hairline-card space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="reviewer-workload-heading" className="vy-serif text-lg">
            Reviewer workload
          </h2>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            Last {data.windowDays} days · admin-only operational counts by clinical reviewer; no patient identifiers.
          </p>
        </div>
        <a
          href={`/api/analytics/reviewers/export?days=${data.windowDays}`}
          className="rounded-full border px-4 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ring)]"
        >
          Download reviewer CSV
        </a>
      </div>

      <div className="flex flex-wrap gap-4 text-sm">
        <span>
          <strong className="vy-numeral">{data.unassignedOpen}</strong> unassigned open
        </span>
        <span>
          <strong className="vy-numeral">{data.reviewers.length}</strong> clinical reviewers
        </span>
      </div>

      {data.reviewers.length === 0 ? (
        <p className="text-sm text-muted-foreground">No clinical reviewers in this organisation yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs" aria-label="Reviewer workload counts">
            <thead>
              <tr className="border-b">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Reviewer
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Role
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Assigned open
                </th>
                <th scope="col" className="py-2 font-medium">
                  Resolved in window
                </th>
                <th scope="col" className="py-2 pl-3 font-medium">
                  Median turnaround
                </th>
              </tr>
            </thead>
            <tbody>
              {data.reviewers.map((reviewer) => (
                <tr key={reviewer.id} className="border-b last:border-0">
                  <td className="break-all py-2 pr-3">
                    {reviewer.email}
                    {reviewer.disabled && <span className="ml-2 text-muted-foreground">· deactivated</span>}
                  </td>
                  <td className="py-2 pr-3">{reviewer.role}</td>
                  <td className="vy-numeral py-2 pr-3">{reviewer.assignedOpen}</td>
                  <td className="vy-numeral py-2 pr-3">{reviewer.resolvedInWindow}</td>
                  <td className="vy-numeral py-2">{formatDuration(reviewer.turnaround.medianMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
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
