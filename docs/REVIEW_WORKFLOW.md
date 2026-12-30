# REVIEW_WORKFLOW — confirm-queue assignment, comments, escalation flags, resolved records and attribution

**Document ID:** CLIN-WF-001
**Date:** 2026-12-29
**Status:** backend **and review-console UI** implemented and tested for
assignment, comments, the escalation flag and the read-only resolved-review
record view; **no separate signed/attested approval-record workflow yet.** The
safety law of the confirm queue is unchanged.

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
- `ConfirmQueueItem.escalatedAt DateTime?`, `escalatedById String?` → optional
  relation to `User` (`QueueEscalator`, `onDelete: SetNull`, indexed),
  `escalationReason String @default("")` — the reviewer escalation flag. NULL/
  empty means not flagged.

### Service `apps/web/src/lib/queue-review.ts`

All functions take the authenticated `Principal` and resolve the prescription
through the same served-patient scope the queue routes use (`scopeFor` +
`prescriptionInScope`). Missing, foreign and unclaimed rows all answer
`404 "No queue row for that field"` — no existence oracle. Input shape errors are
400. A resolved queue item cannot be assigned or escalated (409).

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
- `setQueueEscalation(principal, {prescriptionId, fieldIndex, escalated, reason?})`
  - `escalated: true` requires a trimmed reason of 1–1000 chars with no control
    characters; `escalated: false` clears the flag (reason ignored).
  - Sets/clears `escalatedAt`, `escalatedById` (principal user id, NULL on the
    dev-open demo path, never guessed) and `escalationReason`. It never changes
    queue state, assignment or verdict and never unblocks a plan; a resolved item
    is 409.
  - Writes `queue.escalated` / `queue.escalation_cleared` audit rows with
    `{organizationId, actorId}`; audit metadata names only
    `{prescriptionId, fieldIndex}` (the free-text reason is not copied into the
    audit log).
- `listResolvedQueueRecords(principal, {limit?})` — read-only terminal decisions
  for the served patient, newest first (default 25, max 50). Joins each terminal
  `ConfirmQueueItem` (`confirmed`/`rejected`) to its matching resolution
  `QueueTransition`; a terminal row without a transition is skipped, never
  invented. Returns `{ id, prescriptionId, fieldIndex, rawText, resolvedBrand,
  state, resolvedAt, actor, actorId, actorRole, note }`; `actorRole` is looked up
  only among users of the caller's organisation (NULL otherwise), and no staff
  email is returned. Missing/out-of-scope patient → empty list.
- `QUEUE_ITEM_NOT_FOUND` constant shared with the route-level 404 text.

### Routes (all guarded)

| Route | Capability | Notes |
|---|---|---|
| `POST /api/queue/assign` | `clinical_write` | body `{prescriptionId, fieldIndex, assigneeId: string \| null}` |
| `POST /api/queue/escalate` | `clinical_write` | body `{prescriptionId, fieldIndex, escalated: boolean, reason?: string}`; review flag only |
| `GET /api/queue/comment` | `read` | `?prescriptionId=…&fieldIndex=…` (fieldIndex optional) |
| `POST /api/queue/comment` | `clinical_write` | body `{prescriptionId, fieldIndex, body}` |
| `GET /api/queue/reviewers` | `clinical_write` | org staff directory for assignment |
| `GET /api/queue/resolved` | `read` | served-patient resolved-review records (newest first; default 25, max 50) |

`GET /api/queue` (open work list and per-prescription queue) now includes
`assignedToId` plus `escalatedAt`, `escalatedById` and `escalationReason` for
each open item.

### Escalation flag (2026-12-29)

The flag is deliberately not a state transition: it marks a pending item for
senior attention with a reviewer-authored reason. Only pending rows can be
flagged or cleared; missing/foreign/unclaimed rows share the queue's one 404 and
resolved rows answer 409. Attribution is the principal's user id (NULL on the
dev-open demo path); the audit event does not store the free-text reason. The
flag does not unblock plans and can be cleared explicitly; once resolved the
item leaves the open list and further escalation attempts are refused.

### Resolved review records (2026-12-29)

`GET /api/queue/resolved` is the read model for terminal decisions. It is scoped
to the served patient like `/api/queue` and requires `read`. Each record is built
from a terminal `ConfirmQueueItem` plus its first matching `QueueTransition` to
`confirmed`/`rejected`; rows with no transition are omitted. `resolvedAt`,
actor/actorId and note come from the transition, the resolved brand from the
queue row, and `actorRole` only from a same-organisation user. This is approval
evidence from the append-only transition, not a separate signed attestation.
The Review console shows a Resolved reviews section and refreshes it after a
successful resolution.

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
  assign/unassign/comment/escalation rows) carry `{organizationId, actorId}`.

## Tests

`apps/web/tests/queue-review.test.ts` — **31 tests / 152 assertions** against a
temp Prisma SQLite DB: assignment to same-org clinician; cross-org / viewer /
caregiver / unknown assignee refused with 422; foreign / missing / unclaimed rows
share the 404; resolved item 409; invalid input 400; unassign; queue status still
blocked and shows assignee; attributed audit rows; comments appended with author
and role, listed oldest-first and filterable; comment does not resolve; foreign
comment 404 / foreign list empty; invalid comment bodies refused; transition
`actorId` recorded; reviewer list excludes other orgs and non-clinical roles;
thin route wiring (400 validation / 200 envelope); escalation flag with trimmed
reason, validation 400, pending state/assignment unchanged, attributed
`queue.escalated` / `queue.escalation_cleared` audit without free-text reason,
resolved 409 and foreign/missing/unclaimed shared 404; resolved-review records
(terminal decision with transition attribution and same-organisation role,
foreign scope empty, terminal row without a transition omitted) and the
`GET /api/queue/resolved` envelope. Full web suite at the original
assignment/comments change: 655 tests / 35 files / 11 347 assertions, 0 fail.
At this escalation pass: **768 tests / 49 files / 12 362 assertions**, 0 fail;
API 600; typecheck/lint/build clean. At the resolved-records pass: **778 tests /
49 files / 12 413 assertions**, 0 fail; API 600; typecheck/lint/build clean.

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
- an **escalation** input (`aria-label="Escalation reason for field N"`, max
  1000) and **Flag for escalation** button (disabled unless the item is active and
  the trimmed draft is non-empty), plus **Clear escalation** when `escalatedAt` is
  set. The flag renders `Flagged for escalation: <reason>` on the item.
  Successful flag/clear announces "Queue item flagged for escalation." /
  "Escalation cleared." through the existing `StatusLine`; failures go through
  `AlertLine`. The item remains pending and blocked throughout.
- a **Resolved reviews** section below the queue (skeleton while loading,
  unavailable message on failure, "No resolved reviews yet." when empty): each
  record shows decision/field, raw read → resolved brand, reviewer role/user id
  (or the stored actor label), timestamp and note. It refreshes after a
  successful resolution and is read-only; no new `aria-live` region is added.
- an **Escalated reviews** section (2026-12-30, P5-11) below the queue and above
  the resolved list: pending queue items of the served patient that carry the
  escalation flag, newest escalation first, from `GET /api/queue/escalated`
  (`read` capability, served-patient scope, limit clamped 1..50 default 25).
  Each row shows field index, raw read, escalator role + user-id prefix (role
  resolved only for same-organisation users; no staff email), timestamp and the
  reviewer-authored reason. Skeleton while loading, unavailable message on
  failure, "No escalated reviews." when empty. It refreshes after a successful
  resolution and is read-only — a resolved row with a retained flag is **not**
  listed; the list never changes queue state, assignment, verdict or plan
  access; no new `aria-live` region is added.

Escalated review list tests (`tests/queue-review.test.ts`, 2026-12-30): pending
escalated items are listed for the served patient with escalator role and
reason, another organisation sees nothing, clearing removes the item, a resolved
row with a retained flag is excluded and the list read leaves queue state
untouched; the route answers 200 with an envelope after the gate.
Browser verification 2026-12-30: `e2e/product.spec.ts`, `e2e/review-workflow.spec.ts`,
`e2e/wcag22.spec.ts`, `e2e/theme.spec.ts` and `e2e/accessibility.spec.ts` ran
**51/51 passed** against the production standalone build with the Escalated
reviews section present (no new axe violations, reflow/target-size/focus gates
hold).

The console was already one of the eight "writer" panels, so the status-message
law (`tests/status.test.ts`) continues to hold: no new `aria-live` regions were
added, every catch block sets state, and the single-active-draft convention is
kept (`activeKey` = `prescriptionId:fieldIndex` for the comment box; the
escalation draft follows the same single-active-draft convention). The
reviewer directory load 403s for a read-only role; the message is shown and the
select stays empty.

E2E `e2e/review-workflow.spec.ts` (main dev-open Playwright suite): creates one
temporary clinician in org_demo via Prisma, verifies an invented brand to queue
it, opens Review, waits for that clinician in the select, assigns, checks
`/api/queue` reports `assignedToId`, flags the item with a senior-review reason,
checks `/api/queue` reports `escalatedAt`/`escalationReason` and that assignment
is unchanged, opens Comments, adds one, sees it listed, runs axe
(`wcag2a/2aa/21a/21aa/22aa`, no serious/critical violations) with the escalation
flag and comment panel visible, clears escalation, then unassigns. It deletes the
fixture user afterwards. The product e2e review journey resolves an invented read and now also asserts the Resolved reviews region contains the confirmed Fakezol 500 record. Combined browser run 2026-12-29: **44 passed** (review-workflow 1, product 17, WCAG 2.2 + theme 26); the earlier isolated review-workflow run was 1 passed (19.8 s).

## Escalation routing (P5-2, 2026-12-30)

An escalation can now be **routed to a named senior reviewer of the same
organisation**. `ConfirmQueueItem.escalatedToId` (nullable FK, `onDelete:
SetNull`, indexed) is set only through `setQueueEscalation(principal,
{prescriptionId, fieldIndex, escalated, reason, routeToId?})` in
`src/lib/queue-review.ts`, and is validated exactly like an assignment: the
target must be a same-organisation user with the `clinical_write` capability and
not disabled; "no such user", "another organisation", "disabled" and "role
cannot resolve a clinical field" all answer the same `422` (anti-oracle).
`routeToId` must be a string id or null (else 400). Routing is only meaningful
on a new escalation: re-escalating without `routeToId` clears a previous route,
and clearing the escalation clears the route too. The audit event
`queue.escalated` carries `{prescriptionId, fieldIndex, routedToId}`.

`listEscalatedQueueRecords` (the read-only escalated case list, `GET
/api/queue/escalated`) now returns `routedToId` and `routedToRole` alongside the
escalator role; the console **Escalated reviews** section shows "Routed to
&lt;role&gt;" when a route is set. Routing is a workflow label only — it never
changes queue state, verdict, plan access or the assignment, and it sends no
notification (there is no email delivery in this build).

Tests: `tests/queue-review.test.ts` — 3 new tests (file 37 tests / 206
assertions): routing to a same-org clinical reviewer exposes the routed role in
the list and the id in the audit; re-escalation without a route and clearing
both clear the route; viewer/caregiver/foreign/disabled/unknown ids are 422 and
malformed ids 400 with nothing written.

## Not built / open

- **Escalation notifications** and a separate senior-review workflow: not
  built. Escalation now carries an optional route to a same-organisation
  clinical reviewer (`escalatedToId`, P5-2, above) and the read-only escalated
  case list shows the routed role, but there is no notification (no email
  delivery), no separate review status beyond the queue state, and routing does
  not change the working assignment.
- **Separate signed/attested approval record** distinct from the append-only
  `QueueTransition`: absent. The read-only Resolved reviews view is derived from
  terminal queue rows plus matching transitions; a terminal row without a
  transition is never shown as an approval record.
- **Turnaround / workflow-completion analytics**: org-level aggregate queue
  turnaround, pending-escalated count and admin-only reviewer workload counts
  exist in `getOrgAnalytics` / `getReviewerWorkload` and their routes, and are
  shown in the Insights and Team panels (`docs/ORG_ANALYTICS.md`, 2026-12-29);
  per-reviewer performance scoring/trends and approval-record or
  workflow-completion reporting remain absent.
- **Reviewer directory scope**: `/api/queue/reviewers` returns id/email/role for
  clinical_write staff of the caller's organisation; this is staff data, not
  patient data, but showing emails in the select is a product/privacy choice to
  revisit (names instead of emails).
- **Named professional reviewer / policy approval** (HRD-12, HRD-18): the
  capability policy remains provisional; this code does not approve it.
- No role-specific "pharmacist" role exists in `ROLES` (`clinician`/`reviewer`
  carry the clinical capabilities); adding/renaming roles is a policy decision
  (HRD-18).
