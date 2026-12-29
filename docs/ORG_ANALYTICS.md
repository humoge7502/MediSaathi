# ORG_ANALYTICS — organisation-level operational reporting (Phase Five F, P5-3)

**Document ID:** OPS-ANALYTICS-001
**Date:** 2026-12-29
**Status:** backend service + read route + Insights UI + aggregate CSV export implemented and tested; **no PDF export and no scheduled report.**

## What it reports (one organisation, last N days; default 30, clamped 1–365)

`GET /api/analytics/org?days=N` → `ok({ analytics })`.

| Section | Fields | Source |
|---|---|---|
| `review` | `open` (pending queue items), `assignedOpen` (pending with an assignee), `escalatedOpen` (pending with an escalation flag), `resolvedInWindow`, `confirmedInWindow`, `rejectedInWindow`, `turnaround { samples, medianMs, meanMs, p90Ms }` | `ConfirmQueueItem`, `QueueTransition` |
| `prescriptions` | `totalInWindow`, `byVerdict[]` | `Prescription` via `patient.organizationId` |
| `followUp` | `activePlans`, `alertsInWindow`, `alertsUnacknowledgedInWindow`, `dosesScheduledInWindow[]` (by status) | `TherapyPlan`, `EscalationEvent`, `Dose` via medication→plan→patient |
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
`meta`, `review`, `prescriptions` and `followUp`. Text cells are RFC-4180 quoted;
values beginning with a spreadsheet-formula prefix (`=`, `+`, `-`, `@`, tab or
CR, allowing leading whitespace) are prefixed with `'` so opening the report in
a spreadsheet cannot evaluate a label as a formula. No patient identifiers,
review reasons or staff identities are exported.

## Code

- `apps/web/src/lib/org-analytics.ts` — `getOrgAnalytics`, `normalizeWindowDays`,
  `turnaroundStats`, `orgAnalyticsCsv`, types.
- `apps/web/src/app/api/analytics/org/route.ts` — guarded GET.
- `apps/web/src/app/api/analytics/org/export/route.ts` — guarded aggregate CSV attachment.
- `apps/web/tests/org-analytics.test.ts` — 12 tests / 69 assertions: day
  normalisation, turnaround stats (empty/odd/even/invalid), clinic A counts &
  isolation from clinic B, pending-only `escalatedOpen` counting (a resolved
  row retaining its flag is excluded), `days=1` boundary filtering, empty-org
  zeros, route wiring (`days=abc` → 30, `days=9999` → 365), stable CRLF CSV rows,
  formula neutralisation/comma quoting, and export route headers/days clamp.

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

## Not built / open

- No PDF export; CSV export is implemented above.
- No per-branch / per-clinician breakdown (no branches exist yet).
- No scheduled reports, rollups or retention policy for analytics.
- Turnaround is measured only over in-window resolutions of in-window-resolved
  items; items resolved before the window are excluded by construction.
- No staff-performance or turnaround-by-reviewer reporting.
- Aggregate counts follow the org's served data quality: unclaimed prescriptions
  (patientId null) are excluded like everywhere else in the tenant model.
