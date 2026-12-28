# REVIEW_WORKFLOW — confirm-queue assignment, comments and attribution

**Document ID:** CLIN-WF-001
**Date:** 2026-12-28
**Status:** backend **and review-console UI** implemented and tested; **no
escalation workflow and no separate approval-record workflow yet.** The safety
law of the confirm queue is unchanged.

## What the confirm queue is

An uncertain prescription field is persisted as a `ConfirmQueueItem`
(`pending → confirmed | rejected`, first transition wins). While any item is
pending for a prescription, plan generation is blocked. This was already true
before this change and is not altered here.

## What was added (Phase Five D, tracker P5-2)

### Schema (additive)

- `ConfirmQueueItem.assignedToId String?` → optional relation to `User`
  (`QueueAssignee`, `onDelete: SetNull`), indexed.
- `QueueComment` — append-only reviewer comment on `(prescriptionId, fieldIndex)`:
  `authorId String?` (user FK, `SetNull`), `authorRole String`, `body String`,
  `createdAt`. No edit or delete API exists.
- `QueueTransition.actorId String?` — the authenticated principal's user id when a
  transition is made by a session; NULL on the anonymous demo/dev-open path (never
  guessed).

### Service `apps/web/src/lib/queue-review.ts`

All functions take the authenticated `Principal` and resolve the prescription
through the same served-patient scope the queue routes use (`scopeFor` +
`prescriptionInScope`). Missing, foreign and unclaimed rows all answer
`404 "No queue row for that field"` — no existence oracle. Input shape errors are
400. A resolved queue item cannot be assigned (409).

- `assignQueueItem(principal, {prescriptionId, fieldIndex, assigneeId})`
  - `assigneeId: null` unassigns.
  - Otherwise the user must exist, belong to the **caller's organisation** and
    hold the `clinical_write` capability (`roleAllows` over `CAPABILITY_ROLES`).
    Missing user, another clinic's user and a viewer/caregiver id all return one
    422 `"assignee is not a clinical reviewer in this organisation"` (no user
    enumeration).
  - Does **not** change state/verdict and does not unblock a plan.
  - Writes `queue.assigned` / `queue.unassigned` audit rows with
    `{organizationId, actorId}`.
- `addQueueComment(principal, {prescriptionId, fieldIndex, body})`
  - Body trimmed, 1–2000 chars, no control characters; stores `authorId` =
    principal user id (NULL on demo path, never invented) and `authorRole`.
  - Never changes state/verdict. Audit `queue.comment` with attribution.
- `listQueueComments(principal, prescriptionId, fieldIndex?)` — oldest first (max
  500); out-of-scope/missing prescription → empty list.
- `listAssignableReviewers(principal)` — users of the caller's organisation with
  `clinical_write`, returning id/email/role (never password hash/session data).
- `QUEUE_ITEM_NOT_FOUND` constant shared with the route-level 404 text.

### Routes (all guarded)

| Route | Capability | Notes |
|---|---|---|
| `POST /api/queue/assign` | `clinical_write` | body `{prescriptionId, fieldIndex, assigneeId: string \| null}` |
| `GET /api/queue/comment` | `read` | `?prescriptionId=…&fieldIndex=…` (fieldIndex optional) |
| `POST /api/queue/comment` | `clinical_write` | body `{prescriptionId, fieldIndex, body}` |
| `GET /api/queue/reviewers` | `clinical_write` | org staff directory for assignment |

`GET /api/queue` (open work list and per-prescription queue) now includes
`assignedToId` for each item.

### Attribution on resolve (SEC-009 groundwork)

`POST /api/queue` previously trusted the free-text `actor` in the request body
and wrote `auditLog` rows with no organisation or actor. Now:

- the principal comes from the auth gate (no second `currentPrincipal()` read);
- for an authenticated caller, `actor`/`actorId` in the queue item and
  `QueueTransition` is the session user id — the request body's `actor` is
  **ignored**;
- the free-text `actor` fallback still applies only on the anonymous
  demo/dev-open path (where there is no user to name);
- `queue.resolve`, `queue.replayed`, `queue.unreadable_record` audit rows (and the
  new assign/unassign/comment rows) carry `{organizationId, actorId}`.

## Tests

`apps/web/tests/queue-review.test.ts` — **23 tests** against a temp Prisma SQLite
DB: assignment to same-org clinician; cross-org / viewer / caregiver / unknown
assignee refused with 422; foreign / missing / unclaimed rows share the 404;
resolved item 409; invalid input 400; unassign; queue status still blocked and
shows assignee; attributed audit rows; comments appended with author + role,
listed oldest-first and filterable; comment does not resolve; foreign comment
404 / foreign list empty; invalid comment bodies refused; transition `actorId`
recorded; reviewer list excludes other orgs and non-clinical roles; thin route
wiring (400 validation / 200 envelope). Full web suite at this change: 655 tests
/ 35 files / 11 347 assertions, 0 fail; typecheck and lint clean.

### UI (`src/components/app/console.tsx`)

Each open queue item now renders:

- a **reviewer select** (`aria-label="Assign field N to a clinical reviewer"`):
  default "Unassigned" plus the directory from `/api/queue/reviewers` (the
  current assignee is kept as an option even if the directory did not load).
  Choosing a reviewer posts `/api/queue/assign`; choosing "Unassigned" posts
  `assigneeId: null`. Announced via the console's existing `StatusLine`
  ("Reviewer assigned." / "Assignment cleared."); failures via `AlertLine`.
- a **Comments** button that loads `/api/queue/comment?prescriptionId=…&fieldIndex=…`,
  shows "No comments yet." when empty, and reveals a labelled comment input
  (max 2000) + **Add comment** button. A successful post announces "Comment
  recorded." and re-reads the list. Errors are shown through `AlertLine`.

The console was already one of the eight "writer" panels, so the status-message
law (`tests/status.test.ts`) continues to hold: no new `aria-live` regions were
added, every catch block sets state, and the single-active-draft convention is
kept (`activeKey` = `prescriptionId:fieldIndex` for the comment box). The
reviewer directory load 403s for a read-only role; the message is shown and the
select stays empty.

E2E `e2e/review-workflow.spec.ts` (main dev-open Playwright suite): creates one
temporary clinician in org_demo via Prisma, verifies an invented brand to queue
it, opens Review, waits for that clinician in the select, assigns, checks
`/api/queue` reports `assignedToId`, opens Comments, adds one, sees it listed,
runs axe (`wcag2a/2aa/21a/21aa/22aa`, no serious/critical violations) with the
new controls open, then unassigns. It deletes the fixture user afterwards.
Local run 2026-12-28: **1 passed** (16.7 s).

## Not built / open

- **Escalation workflow** (e.g. escalate a stuck queue item to a senior
  reviewer): absent. No separate review-case list or review-status beyond the
  queue state.
- **Approval records** distinct from the queue transition: absent.
- **Turnaround / workflow-completion analytics**: org-level aggregate queue
  turnaround exists in `getOrgAnalytics` / `GET /api/analytics/org` and is shown
  in the Insights organisation operations panel (`docs/ORG_ANALYTICS.md`,
  2026-12-29); per-reviewer, approval-record or workflow-completion reporting is
  absent.
- **Reviewer directory scope**: `/api/queue/reviewers` returns id/email/role for
  clinical_write staff of the caller's organisation; this is staff data, not
  patient data, but showing emails in the select is a product/privacy choice to
  revisit (names instead of emails).
- **Named professional reviewer / policy approval** (HRD-12, HRD-18): the
  capability policy remains provisional; this code does not approve it.
- No role-specific "pharmacist" role exists in `ROLES` (`clinician`/`reviewer`
  carry the clinical capabilities); adding/renaming roles is a policy decision
  (HRD-18).
