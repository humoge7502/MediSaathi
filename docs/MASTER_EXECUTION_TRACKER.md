# MASTER_EXECUTION_TRACKER.md — the durable record of this mandate

**Document ID:** GOV-TRACK-001
**Version:** 1.0
**Date:** 2026-12-28
**Baseline:** `docs/EXECUTION_BASELINE.md`

> **What this is.** The one place that says what is done, what is verified, and
> what is blocked on a human. Every row has a status from the closed set below.
> `HUMAN_REVIEW_REQUIRED` is never written as `VERIFIED`. No row claims clinical
> validation, regulatory approval, a licence, a customer or revenue.
>
> **Statuses:** NOT_STARTED · IN_PROGRESS · IMPLEMENTED · TESTED · VERIFIED ·
> HUMAN_REVIEW_REQUIRED · BLOCKED · DEFERRED

---

## Rule of use

A row may only be moved to `TESTED` when a listed test exists and passes on
the commit named in the Evidence column. `VERIFIED` additionally requires the
result to be reproducible from the commands in `EXECUTION_BASELINE.md` §4. No
row is `VERIFIED` for anything that depends on a human decision.

---

## Phase Zero — repository discovery

| ID | Task | Status | Evidence / note |
|---|---|---|---|
| P0-1 | Inspect repository tree, history, PRs, CI | **TESTED** | `EXECUTION_BASELINE.md` §§1,4,8. 2026-12-28 inspection: PR #1 head `ea578d6`, branch 57 ahead of master, 0 behind; CI api, web, container, dependency review and secret scan success, web-e2e in progress at inspection; no open issues |
| P0-2 | Author execution baseline | **TESTED** | `docs/EXECUTION_BASELINE.md` |
| P0-3 | Author master execution tracker | **TESTED** | this file |
| P0-4 | Author current architecture summary | **IMPLEMENTED** | `docs/ARCHITECTURE_CURRENT.md` |
| P0-5 | Author release-readiness decision | **IMPLEMENTED** | `docs/RELEASE_READINESS.md` |
| P0-6 | Author/refresh repository audit deliverable | **IMPLEMENTED** | `docs/REPOSITORY_AUDIT.md` (2026-12-27) — F-01..F-20 current findings with the mandate's required fields (component, problem, severity, evidence, impact, fix, autonomous?, test). Prior `docs/audit/REPOSITORY_AUDIT.md` (2026-09-10) kept as historical. |
| P0-7 | Verify prior docs against code (do not trust history) | **IN_PROGRESS** | three stale licensing claims corrected (baseline §5); several "missing" claims in old docs are stale (e.g. `NOTICE` exists now) |

---

## Phase One — dataset licensing (P0)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P1-1 | Machine-readable dataset approval manifest | **TESTED** | `data/dataset_approval.json`; `data/sources.json` unchanged as provenance record |
| P1-2 | Enforcement gate, three separated modes | **TESTED** | `tools/check_dataset_approval.py`; structural mode in `make data-check` and a named CI step (`.github/workflows/ci.yml`) |
| P1-3 | Negative-first gate tests | **TESTED** | `apps/api/tests/test_dataset_approval.py` — 25 tests; includes `test_commercial_mode_fails_today` |
| P1-4 | Dataset register | **TESTED** | `docs/DATASET_REGISTER.md` — 16 datasets, counts measured |
| P1-5 | Licensing matrix | **TESTED** | `docs/DATA_LICENSING_MATRIX.md` |
| P1-6 | Quarantine register | **TESTED** | `docs/DATA_QUARANTINE_REGISTER.md` — 7 blocked, 7 of 8 clinical datasets |
| P1-7 | Clinical data provenance | **TESTED** | `docs/CLINICAL_DATA_PROVENANCE.md` — 6 evidence tiers; T6 = 0 |
| P1-8 | Human decisions register | **TESTED** | `docs/HUMAN_REQUIRED_DECISIONS.md` — 17 rows, HRD-01..17, no dangling references |
| P1-9 | Clear the 571 uncited contraindication rows | **BLOCKED** | HRD-03 clinical attribution; engineering cannot decide which rules to keep |
| P1-10 | Separate commingled strata (brands, salad) by provenance | **NOT_STARTED** | would reduce the commercial blocker; depends on direction from HRD-01/08 |
| P1-11 | Obtain commercial licence / replacement for DDInter corpus | **HUMAN_REVIEW_REQUIRED** | HRD-02 — makes product unsellable |
| P1-12 | Confirm UMLS licence held by operating entity | **HUMAN_REVIEW_REQUIRED** | HRD-07 |
| P1-13 | Add `data/LICENSES/` full upstream licence texts | **IMPLEMENTED** | 2026-12-27: `data/LICENSES/CC-BY-NC-SA-4.0.txt` (DDInter component) and `CC-BY-NC-SA-3.0-IGO.txt` (WHO AWaRe), downloaded from creativecommons.org with URL/date and SHA-256 in `data/LICENSES/README.md`. Other sources' texts not bundled (CredibleMeds proprietary; FDA/NLM/NHS described in NOTICE). Does not alter any quarantine verdict. |

---

## Phase Two — clinical safety and governance (P0/P1)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P2-1 | Population gate — API tier | **TESTED** | `apps/api/app/safety/population.py` + gate in `verdict.py` before every rule; `6acaed9` |
| P2-2 | Population gate — web tier | **TESTED** | `apps/web/src/lib/safety/population.ts` + gate at top of `runSafetyPlane`; `b105d74` |
| P2-3 | Gate tests, both tiers + cross-tier equality | **TESTED** | `apps/api/tests/test_population_gate.py` 34; `apps/web/tests/population-gate.test.ts` 23 |
| P2-4 | Re-seal parity corpus for gated contexts | **TESTED** | v12→v13; 13 cases re-labelled with `pre_gate_expect`; both runners 164/164 |
| P2-5 | Approve the population boundary + wording | **HUMAN_REVIEW_REQUIRED** | HRD-10 — gate default is over-inclusive, not clinically approved |
| P2-6 | Corpus-coverage disclosure (H-02) | **HUMAN_REVIEW_REQUIRED** | HRD-11 — wording is a clinical communication decision |
| P2-7 | Formal clinical rule approval workflow / registry | **IMPLEMENTED (workflow) / BLOCKED (no reviewer)** | `docs/CLINICAL_RULE_APPROVAL_WORKFLOW.md` defines the required fields, evidence tiers and steps; no reviewer appointed (**HRD-12**), **T6 = 0**, rule registry still absent |
| P2-8 | Clinical hazard log deliverable | **IMPLEMENTED** | `docs/CLINICAL_HAZARD_LOG.md` — H-01..H-10 indexed with measured control state, test evidence and blocking human decision (HRD-10/11/18/03/12); every residual risk still **Not signed**. Source `docs/clinical/CLINICAL_RISK_MANAGEMENT.md` residual table updated (H-09 no longer "control absent"; information-for-safety count corrected). |
| P2-9 | Clinically review the boundary | **HUMAN_REVIEW_REQUIRED** | same authority as HRD-10 |
| P2-11 | Mandated clinical deliverable paths (intended use, exclusions, governance, evidence register, safety case, change control) | **IMPLEMENTED** | `docs/CLINICAL_INTENDED_USE.md`, `docs/CLINICAL_EXCLUSIONS.md`, `docs/CLINICAL_GOVERNANCE.md`, `docs/CLINICAL_EVIDENCE_REGISTER.md` (pointers to canonical `docs/clinical/*`), `docs/CLINICAL_SAFETY_CASE.md` (incomplete/unapproved), `docs/CLINICAL_CHANGE_CONTROL.md`, `docs/INCIDENT_REPORTING.md` — all 2026-12-27. No approval implied. |
| P2-10 | Incidents process / patient harm reporting | **IMPLEMENTED (document) / NEVER EXERCISED** | `docs/INCIDENT_REPORTING.md` created (immediate steps, evidence the system can provide, honest status: no deployment, no monitoring, no incident ever reported); canonical clinical process remains `docs/clinical/INCIDENT_MANAGEMENT.md` |
| P2-12 | Atomic dose-action claim (double-dose guardrail) | **TESTED** | 2026-12-28: `apps/web/src/app/api/doses/action/route.ts` conditionally claims `status: "pending"` with `updateMany`; loser re-reads and returns `already_acted`; route uses the validated `guardWith("care_write")` principal; 2 concurrency tests in `tests/family.test.ts`; full web suite 699/39 files/11 589 assertions |

---

## Phase Three — security and privacy (P0)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P3-1 | Authentication enforcement (SEC-001) | **IMPLEMENTED** | `auth-gate.ts`, `guard()`, commits `571ba01`, `e8ff206` — present; full audit not done this pass |
| P3-2 | Tenant / patient isolation tests | **IMPLEMENTED** | `tenancy.test.ts`, `ownership.test.ts` (existing); not re-verified this pass |
| P3-3 | Security audit of auth, session, RBAC, CSRF, uploads, LLM injection | **IN_PROGRESS** | 2026-12-27: read `auth-gate.ts`, `session.ts`, `auth/login` route, all API routes, `proxy.ts`. Added `tests/auth-gate.test.ts` (10 tests: enforce-by-default, exact allowlist, static route-coverage gate). Confirmed **no per-route role enforcement** (any authenticated role can do anything) — documented in `docs/ACCESS_CONTROL_MATRIX.md` §3. **Since addressed**: RBAC implemented (P3-3c, provisional HRD-18) on all guarded routes; HTTP-level auth/role tests added 2026-12-28 (`e2e-auth/auth.spec.ts`, 18 tests, CI step). Full security audit NOT complete (encryption at rest, retention, monitoring, cross-host limiter remain). |
| P3-4 | Threat model / access-control matrix / privacy architecture | **IMPLEMENTED** | Created `docs/ACCESS_CONTROL_MATRIX.md`, `docs/THREAT_MODEL.md`, `docs/SECURITY_TEST_REPORT.md`, `docs/INCIDENT_RESPONSE_PLAN.md`, `docs/BACKUP_AND_RECOVERY.md`; `docs/SECURITY_ARCHITECTURE.md` and `docs/PRIVACY_ARCHITECTURE.md` are pointers to the canonical `docs/global-platform/*` documents |
| P3-3b | 401/403 decision paths of the gate through a simulated request scope and over real HTTP | **TESTED (unit + HTTP)** | `apps/web/tests/auth-gate-decisions.test.ts` (13 tests, 2026-12-27) injects `GateDeps` into `guard()`/`guardWith()`: no session → 401; `requirePrincipal` throws → 401 fail-closed; unauthenticated principal → 401; valid principal returned; no-scope and `DEV_OPEN=1` → anonymous owner; viewer → 403 on writes but read allowed; caregiver/clinician/owner capability boundaries; auth before role. **HTTP-level (2026-12-28)**: `apps/web/e2e-auth/auth.spec.ts` (18 Playwright tests, `playwright.auth.config.ts`, CI `web-e2e` step) against the production standalone build on `:3458` with `MEDISAATHI_AUTH_DEV_OPEN` unset and a throwaway DB: anonymous 401, forged cookie 401, expired session row 401, live session 200 then revoked row 401, constant 401 for wrong password/unknown email, HttpOnly cookie, viewer/caregiver/clinician/owner boundaries over HTTP, logout revokes the old cookie, cross-origin mutation 403, password change revokes old cookie/password, owner-issued reset revokes sessions and allows public acceptance, browser login page/Account tab and reset page/login flows. Locally 18/18 passed 2026-12-28. |
| P3-3d | Session expiry / revocation / token-hash unit tests | **TESTED** | `apps/web/tests/session.test.ts` (8 tests, temp Prisma SQLite): valid token resolves; forged → null; per-token and per-user revocation → null; expired and idle-beyond-cap → null; stored hash ≠ raw token; valid lookup slides `lastSeenAt`. `principalFromToken` exported for the test. |
| P3-3e | Audit attribution (organisation + actor) across guarded routes | **TESTED (partial)** | 2026-12-28: queue routes attributed in round 52; this pass adds `{organizationId, actorId}` to audit rows in `verify` (`verify.run`, `verify.refused`), `plans` (`plan.unreadable_record`, `plan.start_failed`; `plan.started` already had it), `family` (3 actions), `reminders` (`reminders.updated`), `seed` (`seed.demo`, `seed.force_denied`) and switches family/reminders/seed/copilot to the auth-gate principal; `copilot.query` already attributed. `actorId` = session user id or NULL on the demo/dev-open path. `tests/audit-attribution.test.ts` (3 tests) asserts org attribution on verify/reminders/family. 2026-12-28 later: admin-only org-scoped `GET /api/audit` + `GET /api/audit/export` added (P3-8). Still open: older rows remain unattributed, no tamper-evidence hash chain. 2026-12-28: `/api/evals` POST now admin-gated with attribution (P3-10). |
| P3-3f | Caregiver join-code bearer path resolves its own patient across organisations | **TESTED** | 2026-12-28: `GET /api/family?code=` looks up `CaregiverLink` by code and returns `link.patient`; `POST acknowledge_by_code` accepts a valid code without a separate session, scopes the update to `link.patientId`, audits against `link.patient.organizationId` with `actorId: null`; other POST actions remain `guardWith("care_write")`; 2 cross-clinic tests in `tests/family.test.ts`. Privacy/consent policy remains human-owned (HRD-09). |
| P3-3c | Role-based authorisation per route (RBAC) | **TESTED** | `guardWith(capability)` + `CAPABILITY_ROLES` in `src/lib/auth-gate.ts`; all 11 guarded routes converted from bare `guard()`; `403 forbidden for this role`. `tests/auth-gate.test.ts` 16 tests incl. role-policy table and a gate against reverting to bare `guard()`. Policy is a provisional engineering default — **HRD-18** (`HUMAN_REVIEW_REQUIRED` for approval). No HTTP 403-path test yet. |
| P3-5 | Backup/recovery, retention/deletion | **TESTED (utility) / NOT IMPLEMENTED (schedule, off-host, encryption, retention)** | `tools/backup_sqlite.py` — WAL-safe online backup (SQLite `backup()` API), `verify` (integrity_check + manifest sha256), `restore` (verifies first; refuses overwrite unless `--force`; removes stale `-wal`/`-shm` on force). 7 tests `apps/api/tests/test_backup_sqlite.py` (synthetic WAL DB, tamper detection, round-trip). `docs/BACKUP_AND_RECOVERY.md` updated. Still missing: schedule, off-host copy, encryption, retention policy, RPO/RTO, real-data drill. Retention/deletion remains an open privacy decision. |
| P3-6 | Shared rate limiting (SEC-005) | **IN_PROGRESS (both tiers same-host; cross-host open)** | 2026-12-27: API optional SQLite shared limiter (`rate_store.py`, HMAC, 16 tests). 2026-12-28: **web tier** added opt-in SQLite shared store via Prisma `RateLimitHit` + `rate-config.ts`/`rate-store.ts`, HMAC buckets, single atomic `INSERT ... SELECT ... WHERE count < limit`, periodic cleanup, memory fallback for a 30 s cooldown; 11 new tests (`rate-config.test.ts` 6, `rate-store.test.ts` 5), async proxy/bridge suites pass; standalone production HTTP smoke: 3×200 then 429, 3 HMAC rows persisted. Default remains memory on both tiers; **no cross-host store (Redis)**; API counters remain per-process; no multi-worker real deployment measured |
| P3-7 | Password change and admin-issued password reset | **TESTED** | 2026-12-28: `src/lib/account-security.ts`; `POST /api/account/password` (authenticated, current-password check, shared policy, revokes all sessions, clears cookie); `POST /api/staff/password-resets` (admin, org-scoped, owner-only for owner, hashed 30-min single-use token returned once, revokes target sessions and older tokens); `POST /api/auth/reset-password` (public by token, conditional claim, revokes sessions/other tokens, no session created); audit actions without secrets; `PasswordResetToken` model; 10 tests/78 assertions (`account-security.test.ts`), auth e2e 18 (2 API + 2 browser cases). UI: `/login` (`LoginForm`), `/reset/[token]` (`ResetPassword`), workspace Account tab (change password + sign-out), Team Password reset section; status writer law now pins 13 files; product/WCAG/theme loops include Account. No email delivery yet (`docs/PASSWORD_MANAGEMENT.md`). |
| P3-8 | Admin audit read/export and AI-failure read API | **TESTED** | 2026-12-28: `src/lib/audit-query.ts`; `GET /api/audit` and `GET /api/audit/export` (admin, org-scoped, exact action filter, limit clamps, corrupt-meta flag, export truncated flag, JSON attachment/no-store); `GET /api/ai/failures` (admin, org-scoped, sanitized allowlisted fields only). 6 tests/47 assertions (`audit-query.test.ts`); auth e2e extended in place (viewer 403 / owner 200). 2026-12-29: export now writes an attributed `audit.exported` row (limit/actionFilter/count/truncated; no patient data); Team Audit activity adds a Download audit export link. Team panel read-only Audit activity and AI failure log sections added 2026-12-28 (last 20; no metadata values; Team e2e axe covers them; WCAG reflow passes). No dashboard, alerting or tamper-evidence hash chain yet. |
| P3-9 | Revocable caregiver links | **TESTED** | 2026-12-28: `CaregiverLink.revokedAt`; `GET /api/family?code` and `acknowledge_by_code` refuse revoked codes; patient list shows active links only; `POST /api/family/revoke` (`care_write`, patient/org scoped conditional update, 404 for foreign/missing/revoked, audit `family.revoked` code-hint only); Family panel Revoke button + invalid/revoked code error state. 3 new tests in `tests/family.test.ts` (file 21 tests / 294 assertions); product e2e family journey now revokes and asserts 403. No code-expiry policy yet. |
| P3-10 | Eval run cost gate (threat T14) | **TESTED** | 2026-12-28: `POST /api/evals` now calls `guardWith("admin")` BEFORE reading the body; `GET` remains public (published case list, no model call). Audit rows `evals.run` / `evals.failed` carry `{organizationId, actorId}`. Run guard remains as an independent cost control (single-flight + reuse window). `tests/evals-gate.test.ts` 8 tests / 17 assertions: 401 zero model calls, 403 zero calls, authorized reaches suite once, GET no spend, source ordering law. `tests/limits.test.ts` 17 tests still pass. |
| P3-11 | Login-specific proxy rate budget (threat T6) | **TESTED** | 2026-12-28: `POST /api/auth/login` uses its own proxy bucket (`l:`) and budget `MEDISAATHI_RATE_LOGIN` default 10 per `MEDISAATHI_RATE_LOGIN_WINDOW` default 60 s, read through `envPositiveNumber`, separate from generic write/read buckets. All login attempts count, not only failures; not an account lockout. Env examples, compose web env, DEPLOYMENT table and auth e2e harness updated. `tests/proxy.security.test.ts` adds 2 tests: fresh proxy admits 3 then 429 and generic bucket remains allowed; production default/source check. No account lockout, adaptive challenge or cross-host store. |
| P3-12 | Failed-login audit event (T15) | **TESTED** | 2026-12-28: failed `POST /api/auth/login` writes `auth.login_failed` audit rows with normalized email capped at 254 chars, reason `invalid_credentials`, actorId null; organizationId only when the account exists; password/token never stored. Existing `apps/web/e2e-auth/auth.spec.ts` wrong-password/unknown-email test extended in place to query the rows (same 18 auth e2e tests; local 18/18). No central alerting/dashboard/tamper-evidence; unknown-email rows have null org and are not exposed through the org-scoped audit read. |
| P3-13 | Active-session list and sign-out-other-sessions (T5) | **TESTED** | 2026-12-29: `src/lib/session-management.ts`; `GET /api/account/sessions` and `POST /api/account/sessions/revoke` (`sessionId` or `allOthers`); requires an authenticated user verified against the raw cookie, own sessions only; current kept (409 if targeted singly); foreign/missing 404; no token hash/raw token; audit `account.session_revoked` / `account.other_sessions_revoked`; Account tab Active sessions section with skeleton loading, per-row Revoke and Sign out other sessions. New `tests/session-management.test.ts` 4 tests / 34 assertions; auth e2e 18 extended; product/WCAG/theme 43 passed; full web 759 / 48 files / 12 272 assertions. No device/browser labels, IP, notification or MFA/SSO. |

---

## Phase Four — regulatory readiness (P1)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P4-1 | India CDSCO MDR-2017 classification assessment | **HUMAN_REVIEW_REQUIRED** | preparation doc `docs/regulatory/INDIA_REGULATORY_ASSESSMENT.md`; pointer at `docs/REGULATORY_ASSESSMENT_INDIA.md`; 2026-12-28: CDSCO MDSW guidance primary source verified (P4-4; assessment §2.1), which sharpens the criteria but decides no classification; `docs/REGULATORY_HUMAN_DECISIONS.md` lists R-1..R-5, with R-3 text verified and classification decisions not made (HRD-13). |
| P4-2 | International assessment framework | **HUMAN_REVIEW_REQUIRED** | `docs/regulatory/{US,UK,EU,SINGAPORE}_REGULATORY_ASSESSMENT.md`; `docs/INTERNATIONAL_REGULATORY_ROADMAP.md` created (11-question framework + status); HRD-14 |
| P4-3 | QMS plan | **IMPLEMENTED** | `docs/regulatory/QUALITY_MANAGEMENT_PLAN.md` (preparation artefact only); pointer `docs/QUALITY_MANAGEMENT_PLAN.md`; **no ISO 13485 certification or audited QMS** |
| P4-4 | Confirm the 21 July 2026 CDSCO MDS guidance wording | **VERIFIED** | 2026-12-28: official CDSCO PDF retrieved from cdsco.gov.in (HTTP 200; 1,626,215 bytes; 92 PDF pages; SHA-256 `1733B7A1F2F58A92B89A066D22678A3735B00518A3C6C66EA8BAB98553EBBFFE`); official Public Notices page lists "Guidance document on Medical Device Software under MDR-2017" with release date 2026-Jul-21; the image-only first PDF page is the issuing circular (F. No. MED-16028/2/2025-eoffice, dated 21 JUL 2026; OCR-read). Title/Doc No. (CDSCO/MD/GD/MDSW/01/2026), scope, definitions, exclusions, classification, QMS, technical-file, V&V, clinical-evidence and PMS wording read; findings and limits in `docs/regulatory/INDIA_REGULATORY_ASSESSMENT.md` §2.1 and `reports/global-platform/REGULATORY_RESEARCH_LOG.md` §7. No classification, licence or approval implied. |

---

## Phase Five — enterprise product architecture (P1/P2)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P5-1 | Organisations / branches / roles | **IN_PROGRESS** | Existing: `Organization`, `User.role` (owner/admin/clinician/reviewer/caregiver/viewer) and capability gate. 2026-12-28: **staff invitations** implemented — `StaffInvitation` (hashed one-time token, 7-day expiry, single-use, org-scoped), service `src/lib/staff-invitation.ts`, admin routes `GET/POST /api/staff/invitations`, `POST /api/staff/invitations/revoke` and public `POST /api/auth/accept-invite` (creates user in inviting org with invited role + session; only an owner may invite an owner); 18 tests (`tests/staff-invitation.test.ts`); `docs/STAFF_INVITATIONS.md`. **Invitee UI (2026-12-28)**: public `/invite/[token]` page + `src/components/invite-accept.tsx` (password ×2, StatusLine/AlertLine, ninth pinned writer); auth-enforced e2e test 18 (owner invites via API → fresh browser accepts → session works → user in org; axe scan) — auth suite 18 passed locally. **Admin UI (2026-12-28)**: workspace "Team" tab (`src/components/app/team.tsx`; tenth pinned writer) creates invitations, shows the one-time link once, lists invitations and revokes pending ones; `e2e/team.spec.ts` (create → link → axe → revoke) passed locally; Team added to product and wcag22 tab loops. **Branch registry (2026-12-30)**: additive `Branch` model (org-scoped unique name, cascade delete) + admin-only `GET/POST/PATCH /api/org/branches` (`listOrgBranches`/`createOrgBranch`/`renameOrgBranch`); authenticated writes, trim/1-80/no control chars, duplicate 409, foreign/missing 404, audit `org.branch_created`/`org.branch_renamed`; Team tab Branches list/create form; no staff/patient assignment, branch-scoped access, per-branch analytics or delete. See `docs/ORGANISATION_BRANCHES.md`; P5-9. **Not built**: organisation registration UI, branch assignment to staff/patients, email delivery, per-patient staff assignment, patient edit/delete. **Multi-patient selection built 2026-12-28** (`/api/patients`, `/api/patients/select`, workspace Patients tab — P5-5). |
| P5-2 | Pharmacist review workflow | **IN_PROGRESS (assignment + comments + escalation + resolved records + attribution)** | 2026-12-28: `ConfirmQueueItem.assignedToId`, append-only `QueueComment`, `QueueTransition.actorId`; org-scoped service `src/lib/queue-review.ts` (assignee must be a same-org user with `clinical_write`; foreign/missing/unclaimed rows share one 404; resolved items 409) and routes `POST /api/queue/assign`, `GET/POST /api/queue/comment`, `GET /api/queue/reviewers`; `POST /api/queue` now derives actor/actorId from the auth principal (not the request body) and writes attributed audit rows. 31 tests (`tests/queue-review.test.ts`, including 5 escalation tests and 3 resolved-record tests). **UI (2026-12-28)**: review console (`src/components/app/console.tsx`) now shows an assignee select (reviewer directory loaded from `/api/queue/reviewers`), a Comments panel (loads `/api/queue/comment`, adds a comment, lists existing ones, empty state "No comments yet."), announcements via the existing StatusLine/AlertLine; e2e `e2e/review-workflow.spec.ts` drives assign → escalate → comment → axe scan → clear → unassign and passes locally (1/1; WCAG/theme 26/26). **Escalation flag (2026-12-29)**: see P5-8 (flag-only, no routing/case list). **Resolved review records (2026-12-29)**: read-only `GET /api/queue/resolved` (`read`, served-patient scope) returns terminal decisions joined to matching confirmed/rejected transitions (actor/actorId, same-org actorRole, note, resolvedAt, resolved brand); terminal rows without a transition are omitted, no staff email; Review console Resolved reviews section refreshes after resolution; product e2e asserts the region after resolution. **Not built**: escalation routing/notifications, separate signed/attested approval record (transition-derived read model exists), per-reviewer performance/workflow-completion analytics (org aggregate turnaround, CSV export and admin-only reviewer workload exist under P5-3), separate review case list. See `docs/REVIEW_WORKFLOW.md` |
| P5-3 | Org-level analytics/reporting | **TESTED (backend + Insights UI + CSV export + reviewer workload/CSV)** | 2026-12-28: `src/lib/org-analytics.ts` (`getOrgAnalytics(orgId, {days, now})`): org-scoped counts via the patient relation — review queue open/assignedOpen, resolved/confirmed/rejected in window, turnaround (median/mean/p90 from `QueueTransition.createdAt − ConfirmQueueItem.createdAt`, missing transitions skipped, not `updatedAt`), prescriptions by verdict in window, active plans, alerts in window / unacknowledged, doses scheduled in window by status. `normalizeWindowDays` (default 30, clamp 1..365, non-integer → 30), `turnaroundStats`. Route `GET /api/analytics/org?days=N` (`read` capability, org from principal, 503 on failure). 12 tests / 69 assertions (`tests/org-analytics.test.ts`) — helpers, org isolation, pending-only escalatedOpen (resolved retained flags excluded), window boundaries, zero-data shape, route wiring, CSV rows, formula neutralisation and export headers. `docs/ORG_ANALYTICS.md`. **UI (2026-12-29)**: `src/components/app/org-analytics.tsx` mounted below the patient adherence view in the Insights tab: aggregate KPI cards (open reviews, resolved, median turnaround, prescriptions), follow-up workload and prescription-verdict lists; loading/unavailable states; no patient identifiers. **Escalated workload (2026-12-29)**: `review.escalatedOpen` counts pending escalated items only, org-scoped; Open reviews subtext shows assigned/escalated counts; product e2e asserts the subtext. **CSV export (2026-12-29)**: `orgAnalyticsCsv` + guarded `GET /api/analytics/org/export?days=N` (`read`, same org scope/day clamp) returns a `text/csv` attachment with `no-store`/`nosniff`, stable `section,metric,key,value` rows and formula-neutralised text cells; no patient/staff/reason data; Insights `Download CSV` link; product e2e asserts link + CSV header; download writes `analytics.org_exported` audit row with windowDays/format and org/actor. Product 17/17, WCAG/theme 26/26 locally. **Reviewer workload (2026-12-29)**: admin-only `GET /api/analytics/reviewers?days=N` (`getReviewerWorkload`) returns `unassignedOpen` plus per-clinical_write reviewer assignedOpen/resolvedInWindow/turnaround (samples, medianMs, meanMs, p90Ms) with a disabled flag, org-scoped and no patient rows; turnaround uses the same in-window transition law; Team tab Reviewer workload panel; Team e2e seeds a temporary reviewer and asserts the Median turnaround column; auth e2e viewer/caregiver/clinician 403 + owner 200; 18 tests / 106 assertions. **Reviewer CSV export (2026-12-30)**: admin-only `GET /api/analytics/reviewers/export?days=N` returns a tidy `section,metric,key,value` CSV attachment with no-store/nosniff, formula-neutralised reviewer rows (email/role/disabled/assignedOpen/resolvedInWindow/turnaround samples/median/mean/p90) and no patient data; writes `analytics.reviewer_workload_exported` audit event with org/actor/windowDays/format; Team panel adds Download reviewer CSV link; Team e2e asserts link/CSV. **Not built**: PDF export, per-branch breakdown, longer-range rollups/scheduled reports, performance scoring/trends |
| P5-4 | Multilingual instructions | **IMPLEMENTED** | NLG templates (`apps/api/app/nlg/templates.py`), spoken plan, en/ta/hi; no clinical approval of wording |
| P5-5 | Multi-patient registry and active-patient selection | **IMPLEMENTED (tested)** | 2026-12-28: `src/lib/patients.ts`; `GET/POST /api/patients`, `POST /api/patients/select` (`clinical_write`, org-scoped); `scopeFor` honours HttpOnly active-patient cookie for owner/admin/clinician/reviewer and re-verifies org; workspace Patients tab (list/switch/add, context checkboxes); 4 tests/42 assertions (`tests/patients.test.ts`), auth e2e owner test extended in place, product e2e creates/selects, WCAG + theme loops include Patients. No per-patient assignment, consent records, edit/delete, or organisation registration/branches/settings yet. |
| P5-6 | Staff lifecycle: role change and deactivation | **TESTED** | 2026-12-29: additive nullable `User.disabledAt`; `src/lib/staff-management.ts`; admin routes `GET /api/staff/users`, `POST /api/staff/users/role`, `POST /api/staff/users/status`. Role changes and deactivation revoke sessions; deactivation revokes pending reset tokens; disabled accounts refused at login, session lookup and `createSession`, and excluded from queue reviewers/assignment. Self role change/self-deactivation and last-active-owner removal refused; owner-only management of owner accounts; foreign/missing targets 404; mutations require authenticated admin (dev-open anonymous can list with `canManage:false`). Team tab Staff members UI with role select and Deactivate/Reactivate. `tests/staff-management.test.ts` 8 tests / 80 assertions; auth e2e 18 extended in place; product 17/17, Team 1/1, WCAG+theme 26/26 local; full web 755 / 47 files / 12 236 assertions. Docs `docs/STAFF_MANAGEMENT.md`. No delete-user/self-service profile/owner transfer/notifications/MFA. |
| P5-7 | Organisation name setting | **TESTED** | 2026-12-29: `src/lib/org-settings.ts`; `GET/POST /api/org/settings` admin-only, organisation from principal; update requires an authenticated actor, trims and validates 1-120 chars/no control chars, audits `org.name_updated` with old/new name; dev-open anonymous owner can read but not update; Team tab Organisation settings form. `tests/org-settings.test.ts` 4 tests / 35 assertions; auth e2e 18 extended in place (owner GET/rename/restore + viewer 403); local Team 1/1, product 17/17, WCAG 2.2 + theme 26/26 (two checks rerun individually after timeout). Full web 763 / 49 files / 12 308 assertions. Not built: registration UI, branches, other org fields, email delivery, per-patient assignment. |
| P5-8 | Queue escalation flag | **TESTED** | 2026-12-29: additive `ConfirmQueueItem.escalatedAt`, `escalatedById` (`QueueEscalator`, SetNull, indexed), `escalationReason`; `setQueueEscalation` in `src/lib/queue-review.ts` and `POST /api/queue/escalate` (`clinical_write`) flag/clear a pending item with a trimmed 1–1000-char reason; same org/patient scope, missing/foreign/unclaimed 404, resolved 409; audit `queue.escalated`/`queue.escalation_cleared` with org/actor and no reason text; `GET /api/queue` returns the fields; Review console input/buttons and flag display. Flag only: queue state/verdict/assignment/plan-block unchanged; no senior-reviewer routing, case list or notification. `tests/queue-review.test.ts` now 28 tests / 141 assertions (5 new escalation tests); review-workflow e2e 1/1; WCAG 2.2 + theme 26/26. |
| P5-9 | Organisation branch registry | **TESTED** | 2026-12-30: additive `Branch` model (organizationId FK cascade, unique org+name, index); `src/lib/org-branches.ts` (`listOrgBranches`, `createOrgBranch`, `renameOrgBranch`; admin-only, authenticated writes, trim/1-80/no control chars, duplicate 409, foreign/missing 404, audit `org.branch_created`/`org.branch_renamed`); routes `GET/POST/PATCH /api/org/branches`; Team tab Branches section list + Add branch form. `tests/org-settings.test.ts` 8 tests / 75 assertions; auth e2e 18/18 (403/200); Team e2e 1/1; WCAG/theme 26/26. **Not built**: staff/patient branch assignment, branch-scoped access, per-branch analytics, rename/delete UI, organisation registration. See `docs/ORGANISATION_BRANCHES.md`. |

---

## Phase Six — AI and automation governance (P1)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P6-1 | Separate AI extraction from deterministic rules | **TESTED** | two-plane law in `docs/ARCHITECTURE.md`; copilot gated; parity pins engines |
| P6-2 | AI governance docs / model register | **IN_PROGRESS (runtime pin implemented; deployment register not populated)** | Created `docs/AI_GOVERNANCE.md`, `docs/AI_MODEL_REGISTER.md`, `docs/AI_EVALUATION_PLAN.md` and `docs/AI_FAILURE_HANDLING.md`. 2026-12-28: all three web `z-ai-web-dev-sdk` chat calls now require `MEDISAATHI_AI_MODEL` and pass it as the explicit request `model`; unset/invalid fails closed (deterministic extraction fallback, copilot unavailable, judge unavailable), no SDK default; the eval judge also honours the egress kill switch. Tests: `tests/ai-model-config.test.ts` (4 tests / 28 assertions). Actual deployed model identifier/version/hash, provider contract and prompt mapping remain unrecorded (`docs/AI_MODEL_REGISTER.md`). No clinical-performance claim. |
| P6-3 | Prompt-injection protections, structured outputs, fallbacks | **IMPLEMENTED** | partial; exhausted in existing code — not audited this pass |
| P6-4 | Privacy-safe AI failure logging | **IMPLEMENTED (read API + Team UI section 2026-12-28)** | 2026-12-28: `AiFailureEvent` model (org id plain nullable scalar, stage, provider, model, errorName, errorCode, breakerState, latencyMs, createdAt — **no content columns by design**) + `src/lib/ai/failure-log.ts`: `sanitizeAiFailure` allowlist (error NAME/CODE pattern-checked; extras/content dropped), `recordAiFailure` (never throws into the caller or fallback), `listAiFailures` (org-scoped), `configuredModelLabel` (re-exported from `model-config.ts`; pattern-checked). Wired into the copilot model-call catch and the extraction catch; verify passes org id to extraction and copilot route passes it to `answerCopilot`; optional second arg in `extractPrescriptionLines`. 11 tests (`tests/ai-failure-log.test.ts`, 47 assertions) — content absent from persisted rows, org scoping/order/limit, write-failure swallowed, label validation. **Admin read API added** `GET /api/ai/failures` (org-scoped, P3-8) and **Team panel read-only AI failure log section** added 2026-12-28. **Still not built**: central dashboard/alerting; runtime model pinning is now required (P6-2) but deployed model version/hash capture remains unrecorded. |

---

## Phase Seven — testing and release engineering (P1)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P7-1 | Full suite green | **TESTED** | API 600; web **785 tests / 49 files / 12 478 assertions**; test runner uses `--isolate=global` (RES-67); tsc + eslint; next build; parity 164/164 v13; selftest 18/18; eval gate passed |
| P7-2 | Process-global rate limiter test isolation | **TESTED** | `apps/api/tests/conftest.py` autouse fixture; full suite 577 in one run (`7527104`) |
| P7-3 | Documented counts derived, not hand-typed | **TESTED** | `tools/check_claims.py --tier api|web` both OK after each count move |
| P7-4 | CI green on PR #1 | **TESTED** | PR #1 head `37c7ee1`: run `52105902594` **success** after one rerun — the first attempt failed only `e2e/pwa-delivery.spec.ts` ("a reminder … is not announced again on reopen"), a time-window-dependent headed test documented as needing a dose 2–180 min ahead of the real clock; it passed on rerun with no code change (a flake, recorded). Earlier head `9ddc5c2` was green too (run `52104855337`). `mergeable: MERGEABLE`, `mergeStateStatus: CLEAN`. Resolved by merging origin/master (LF dataset hashing, licence detection), fixing demo-check for the H-09 gate, and regenerating the manifest (`59d936cad6bacd07`). |
| P7-5 | Accessibility / performance / backup-restore tests | **NOT_STARTED** this pass | existing e2e not re-run |

---

## Phase Eight — customer-ready product (P2)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P8-1 | Clean B2B onboarding UI | **NOT_STARTED** | product is consumer-shaped; org onboarding absent |
| P8-2 | Product requirements, onboarding playbook, pilot implementation guide | **IMPLEMENTED (docs)** | `docs/PRODUCT_REQUIREMENTS.md` (pointer to `docs/PRD.md`/`docs/product/PRODUCT_STRATEGY.md`), `docs/USER_WORKFLOWS.md` (journeys that exist + absences), `docs/ONBOARDING_PLAYBOOK.md` (manual steps; no self-service onboarding exists), `docs/PILOT_IMPLEMENTATION_GUIDE.md` (preconditions; no pilot has run); `docs/business/PILOT_PROGRAMME.md` canonical |

---

## Phase Nine — business and revenue readiness (P3)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P9-1 | Business docs (model, pricing, ICP, sales) | **IMPLEMENTED (docs, unvalidated)** | `business/` now carries the 9 mandated files as pointers to `docs/business/*` + `docs/fundraising/FIVE_YEAR_FINANCIAL_MODEL.md`; none validated by a customer; no customer/revenue exists |
| P9-2 | Billing / subscription foundations in code | **IMPLEMENTED (foundation + read-only overview UI) — payment collection disabled** | 2026-12-28: additive Prisma models `BillingPlan`, `OrganizationSubscription`, `UsageEvent`, `BillingInvoice`, `SupportCase`; org-scoped service `src/lib/billing/service.ts` (entitlements fail-closed, usage idempotency, invoice/support reads); provider interface with one disabled implementation (`src/lib/billing/provider.ts`); admin-only read route `GET /api/billing/overview`; 22 tests (`tests/billing.test.ts`). **No prices, plans, subscription rows or payment collection are seeded/activated**; no plan-limit enforcement wired into product routes; **UI (2026-12-29)**: read-only Team tab Billing overview (`src/components/app/billing-overview.tsx`) fetching `/api/billing/overview` — payment-collection status, subscription, plan (price/limits "not configured" when null), usage totals, invoices and support cases; skeleton loading and unavailable state; no create/edit/payment controls. Team e2e asserts the heading and payment-disabled text (1/1); WCAG/theme 26/26 local. Still no UI for creating plans/subscriptions, collecting payment or support-case management; payment integration requires HRD-15/16 and legal/tax/terms decisions. See `docs/BILLING_FOUNDATIONS.md` |
| P9-3 | Pricing approval | **HUMAN_REVIEW_REQUIRED** | HRD-16 — no customer, no interview, no revenue recorded anywhere |

---

## Phase Ten — investor and acquisition readiness (P3/P4)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P10-1 | Investor docs (pitch, cap table, valuation scenarios) | **IMPLEMENTED (docs, illustrative only)** | `investor/` now carries the 8 mandated files as pointers to `docs/fundraising/*`; every valuation/cap-table figure is illustrative, not an established valuation (HRD-17) |
| P10-2 | Confirm traction | **NONE** | zero customers, zero interviews, zero revenue — must not be invented |
| P10-3 | Cap table / equity decisions | **HUMAN_REVIEW_REQUIRED** | HRD-17 — founder decision |
| P10-4 | Investor data room | **NOT_STARTED** | `docs/fundraising/DATA_ROOM_INDEX.md` exists as a checklist |

---

## Phase Eleven — documentation and project governance (P3)

| ID | Task | Status | Evidence |
|---|---|---|---|
| P11-1 | README / CONTRIBUTING / SECURITY / CHANGELOG accurate | **IN_PROGRESS** | counts re-derived; docs reconciled where measured |
| P11-2 | PR #1 finding-by-finding remediation report | **IMPLEMENTED** | `docs/PR1_REMEDIATION_REPORT.md` (2026-12-27): F1 licensing — detected/enforced, NOT resolved (HRD-01..09); F2 H-09 — control implemented+tested both tiers, boundary unapproved (HRD-10); F3 templated rules — characterised, UI tier-label still absent (HRD-03/11); PR #1 conflicts/CI resolved (mergeable/CLEAN, green); owner actions listed; PR not merged. |
| P11-3 | GitHub governance settings | **NOT_STARTED** | explicitly out of scope without repository-authorisation; do not change settings |
| P11-4 | CODE_OF_CONDUCT / CODEOWNERS / templates | **IMPLEMENTED (CODE_OF_CONDUCT) / NOT_STARTED (CODEOWNERS)** | `CODE_OF_CONDUCT.md` added 2026-12-27 (short project-specific statement; not claimed to be a published model text); PR/issue templates exist under `.github/`; CODEOWNERS absent (needs a named owner — human decision) |

---

## The one-page truth

| Question | Answer, 2026-12-28 |
|---|---|
| Do the software gates pass on this branch? | **Yes** — API 600, web 785 / 49 files / 12 478 assertions, parity 164/164, eval gate, claims gates, lint, typecheck, next build |
| Is the branch mergeable into master? | **Yes** — PR #1 `MERGEABLE`/`CLEAN`, CI run `52104855337` **success** on head `9ddc5c2` (master was merged in, not force-pushed; the PR itself has **not** been merged) |
| Can the product be sold? | **No** — 7 of 8 clinical datasets blocked by licence; HRD-01..09 unresolved |
| Is a child still screened against adult maxima? | **No** (both tiers refuse since `6acaed9`/`b105d74`) — but the boundary is not clinically approved (HRD-10) |
| Are any clinical rules clinician-approved? | **No** — T6 = 0 |
| Is there a regulatory classification or approval? | **No** — assessment only, HRD-13 open |
| Are there customers or revenue? | **No** — none recorded, none may be invented |
| Release decision | **NOT READY FOR EXTERNAL PILOT** — see `docs/RELEASE_READINESS.md` |
