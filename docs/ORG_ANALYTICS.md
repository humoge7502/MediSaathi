# ORG_ANALYTICS — organisation-level operational reporting (Phase Five F, P5-3)

**Document ID:** OPS-ANALYTICS-001
**Date:** 2026-12-30
**Status:** backend service + read route + Insights UI + aggregate CSV export + admin-only reviewer workload implemented and tested; **no PDF export and no scheduled report.**

## What it reports (one organisation, last N days; default 30, clamped 1–365)

`GET /api/analytics/org?days=N` → `ok({ analytics })`.

| Section | Fields | Source |
|---|---|---|
| `review` | `open` (pending queue items), `assignedOpen` (pending with an assignee), `escalatedOpen` (pending with an escalation flag), `resolvedInWindow`, `confirmedInWindow`, `rejectedInWindow`, `turnaround { samples, medianMs, meanMs, p90Ms }` | `ConfirmQueueItem`, `QueueTransition` |
| `prescriptions` | `totalInWindow`, `byVerdict[]` | `Prescription` via `patient.organizationId` |
| `followUp` | `activePlans`, `alertsInWindow`, `alertsUnacknowledgedInWindow`, `dosesScheduledInWindow[]` (by status) | `TherapyPlan`, `EscalationEvent`, `Dose` via medication→plan→patient |
| `followUps` | `open`, `overdueOpen` (open with `dueAt` before now), `doneInWindow`, `cancelledInWindow` (by `completedAt` within the window) | `FollowUp` by `organizationId` (P5-20/P5-22) |
| `reconciliation` | `reportedActive` (not removed), `reportedAddedInWindow` (by `createdAt`), `reportedRemovedInWindow` (by `removedAt`) | `ReportedMedication` by `organizationId` (P5-27/P5-28) |
| top level | `organizationId`, `generatedAt`, `windowDays`, `since` | — |

- **Organisation scoping**: the principal's organisation; rows are reached via
  the patient relation, so a second clinic's queue/plans/alerts/doses cannot
  enter a count.
- **Turnaround** = `QueueTransition.createdAt − ConfirmQueueItem.createdAt` for
  resolved (confirmed/rejected) items whose resolution transition falls in the
  window. `ConfirmQueueItem.updatedAt` is not used (assignment also writes the
  row). Samples without a matching transition are skipped, never invented.
  Statistics: median (even counts average the middle pair, rounded), mean
  (rounded), p90 (nearest-rank via `ceil(0.9·n)-1`); invalid/negative samples
  are dropped.
- **Escalated open**: `escalatedOpen` counts pending (`state: "pending"`) queue
  items with `escalatedAt` set, scoped through the patient's organisation.
  Resolved rows retain historical escalation fields but are excluded, and
  another organisation's flagged rows never enter the count.
- The API exposes only the count; escalation reasons, reviewer identities and
  patient identifiers are not returned.
- **Window**: every figure except `open`, `assignedOpen`, `escalatedOpen`, `activePlans`,
  `alertsUnacknowledgedInWindow`-eligible counts and the active plans count is
  restricted to `createdAt/updatedAt/scheduledAt ≥ now − days` (and doses
  `≤ now`). Dates are UTC instants; tests pin boundary `daysAgo(1)`.
- **Days input**: non-numeric, non-integer or `< 1` → default 30; `> 365` → 365.
- **Capability**: `read` (aggregate counts only; no patient identifiers are
  returned). The org comes from the authenticated principal; the route returns
  a safe 503 on failure.

## CSV export

`GET /api/analytics/org/export?days=N` returns the same aggregate report as a
downloadable `text/csv; charset=utf-8` attachment named
`org-analytics-<safe-org-id>.csv`, with `cache-control: no-store` and
`x-content-type-options: nosniff`. It uses the same `read` capability, principal
organisation scope and `days` default/clamp as the JSON route and returns a safe
503 on failure.

The CSV has four columns (`section,metric,key,value`), CRLF rows and sections
`meta`, `review`, `prescriptions`, `followUp`, `followUps` and `reconciliation`. Text cells are RFC-4180 quoted;
values beginning with a spreadsheet-formula prefix (`=`, `+`, `-`, `@`, tab or
CR, allowing leading whitespace) are prefixed with `'` so opening the report in
a spreadsheet cannot evaluate a label as a formula. No patient identifiers,
review reasons or staff identities are exported.

The download writes an attributed audit event `analytics.org_exported` with
`{ windowDays, format: "csv" }` and `{ organizationId, actorId }`. An audit
write failure is swallowed by the shared helper and never blocks the CSV
response.

## Reviewer workload (admin-only)

`GET /api/analytics/reviewers?days=N` is guarded by `admin` (owner/admin) and
returns aggregate operational counts for the caller's organisation:
`unassignedOpen` and one row per `clinical_write` user (owner/admin/clinician/
reviewer), sorted by email: `{ id, email, role, disabled, assignedOpen,
resolvedInWindow, turnaround: { samples, medianMs, meanMs, p90Ms } }`.
`assignedOpen` counts pending queue items assigned to that user;
`resolvedInWindow` counts confirmed/rejected resolution transitions by that
reviewer for in-window resolved items; `turnaround` uses those matched
resolutions with the same `QueueTransition.createdAt −
ConfirmQueueItem.createdAt` and `turnaroundStats` laws as the org-level report
(missing/negative samples excluded). Disabled reviewers remain listed with
historical counts and a `disabled` flag. The response has no patient
identifiers, review reasons or patient-level rows; it is admin-only because it
contains staff emails/roles. These are operational workload counts and
turnaround statistics, not a performance score.

### Reviewer workload CSV export

`GET /api/analytics/reviewers/export?days=N` is guarded by `admin` and returns a
downloadable `text/csv; charset=utf-8` attachment named
`reviewer-workload-<safe-org-id>.csv` with `cache-control: no-store` and
`x-content-type-options: nosniff`. It uses the same organisation scope and days
clamp as the workload JSON. The tidy CSV has columns
`section,metric,key,value`: meta rows (`organizationId`, `generatedAt`,
`windowDays`, `since`, `unassignedOpen`) followed by per-reviewer rows keyed by
reviewer email (`role`, `disabled`, `assignedOpen`, `resolvedInWindow`,
`turnaroundSamples`, `turnaroundMedianMs`, `turnaroundMeanMs`,
`turnaroundP90Ms`). It uses the same RFC-4180 quoting and formula-prefix
neutralisation as the organisation CSV; no patient data is present.

The download writes an attributed audit event
`analytics.reviewer_workload_exported` with `{ windowDays, format: "csv" }` and
`{ organizationId, actorId }`; an audit write failure never blocks the CSV.

## Code

- `apps/web/src/lib/org-analytics.ts` — `getOrgAnalytics`, `normalizeWindowDays`,
  `turnaroundStats`, `orgAnalyticsCsv`, `reviewerWorkloadCsv`, `getReviewerWorkload`, types.
- `apps/web/src/app/api/analytics/org/route.ts` — guarded GET.
- `apps/web/src/app/api/analytics/org/export/route.ts` — guarded aggregate CSV attachment.
- `apps/web/src/app/api/analytics/reviewers/route.ts` — admin-only workload GET.
- `apps/web/src/app/api/analytics/reviewers/export/route.ts` — admin-only workload CSV.
- `apps/web/tests/org-analytics.test.ts` — 18 tests / 106 assertions: day
  normalisation, turnaround stats (empty/odd/even/invalid), clinic A counts &
  isolation from clinic B, pending-only `escalatedOpen` counting (a resolved
  row retaining its flag is excluded), `days=1` boundary filtering, empty-org
  zeros, route wiring (`days=abc` → 30, `days=9999` → 365), stable CRLF CSV rows,
  formula neutralisation/comma quoting, export route headers/days clamp,
  export self-audit with actor/org/windowDays, reviewer workload
  active/disabled/viewer-exclusion/org-isolation/window behaviour, per-reviewer
  turnaround statistics, reviewer-workload CSV rows/formula neutralisation/audit
  and the admin workload route envelope.

## UI

`apps/web/src/components/app/org-analytics.tsx` is mounted below the patient
adherence view in the Insights tab. It fetches `/api/analytics/org?days=30`
through the shared client helper and renders aggregate KPI cards (open reviews
with assigned and escalated sub-counts, resolved in window, median turnaround,
prescriptions), follow-up workload and
prescription-verdict counts. Loading shows skeleton cards; an API failure shows
an explicit unavailable message rather than zeros. No patient identifiers are
returned or rendered. The existing product e2e workspace test asserts the panel
is visible, the Open reviews card shows its assigned/escalated subtext, the
Download CSV link is visible, and the export returns `text/csv` with the header
row (product 17/17 and WCAG/theme 26/26 locally, 2026-12-29).

The Team tab (admin surface) mounts `src/components/app/reviewer-workload.tsx`,
which reads `/api/analytics/reviewers?days=30` and renders the unassigned-open
count plus a table (reviewer email, role, assigned open, resolved in window,
median turnaround, deactivated marker). Loading uses skeleton rows; an API
failure/403 shows an unavailable/restricted message. Team e2e creates a
temporary clinician and asserts the heading, admin route envelope, workload
table, Median turnaround column and reviewer row; auth e2e asserts
viewer/caregiver/clinician 403 and owner 200. The panel also renders a
**Download reviewer CSV** link; Team e2e asserts the link and `text/csv` header
row.

## Per-branch analytics (P5-12, 2026-12-30)

`getBranchAnalytics(organizationId, {days, now})` in `src/lib/org-analytics.ts`
splits the same aggregate language by the branch a patient is assigned to
(`Patient.branchId`, P5-10):

- `branches[]` — every branch of the organisation, alphabetically (empty branches
  included, zero counts), with `patients`, `openReviews`, `escalatedOpen`,
  `resolvedInWindow` and `turnaround` (same median/mean/p90 law and
  transition-derived samples as `getOrgAnalytics`; a resolved row without a
  matching transition contributes no sample).
- `unassigned` — patients with no branch **and** any patient whose `branchId`
  is not a branch of this organisation (a data anomaly is counted, never
  dropped and never shown under a foreign branch name).
- Window: `days` defaults to 30, clamped 1..365 (non-numeric → default); open
  counts and patient counts are not windowed, resolved/turnaround are.

Route `GET /api/analytics/branches?days=N` (`read` capability, organisation from
the principal, aggregate counts only — no patient identifiers). The Insights
panel renders a **Branch operations** card (table: branch, patients, open
reviews, escalated, resolved, median turnaround; an **Unassigned** row always
present; `overflow-x-auto` wrapper for 320 px reflow; skeleton while loading,
unavailable message on failure, "No branches defined yet." note when the org has
no branches).

**CSV export (P5-14, 2026-12-30):** `branchAnalyticsCsv(analytics)` serialises
the same four-column CSV as the org report (`section,metric,key,value`): meta
rows, per-branch rows (`name`, `patients`, `openReviews`, `escalatedOpen`,
`resolvedInWindow`, `turnaroundSamples`, `turnaroundMedianMs`, `turnaroundMeanMs`,
`turnaroundP90Ms`), and `unassigned` rows. RFC-4180 quoting and formula-prefix
neutralisation as `orgAnalyticsCsv`. Route
`GET /api/analytics/branches/export?days=N` (`read`, organisation from the
principal) returns `text/csv; charset=utf-8` with
`content-disposition: attachment; filename="branch-analytics-<org>.csv"`,
`cache-control: no-store`, `x-content-type-options: nosniff`, and writes the
audit event `analytics.branch_exported` (`{windowDays, format}`,
organisation + actor). The **Branch operations** card carries a
**Download branch CSV** link.

Tests: `apps/web/tests/branch-analytics.test.ts` — 7 tests / 59 assertions:
per-branch patient/open/escalated/resolved counts with the unassigned bucket
(no-branch + foreign-branch anomaly), org isolation, window clamp and
out-of-window exclusion at 30 vs 60 days, missing-transition turnaround, route
envelope, CSV serialisation with formula-like branch names neutralised, export
route headers + audit event. No branch-scoped access (assignment is a label
only).

## Not built / open

- No PDF export; organisation and reviewer-workload CSV exports are implemented above.
- No **branch-scoped access** (branch assignment is a label; per-branch counts
  and CSV export exist above, P5-12/P5-14); per-reviewer operational workload
  counts exist above, but no performance scoring/rank.
- No scheduled reports, rollups or retention policy for analytics.
- Turnaround is measured only over in-window resolutions of in-window-resolved
  items; items resolved before the window are excluded by construction.
- No staff-performance scoring/ranking or trend charts; only operational counts
  and turnaround statistics.
- Aggregate counts follow the org's served data quality: unclaimed prescriptions
  (patientId null) are excluded like everywhere else in the tenant model.
