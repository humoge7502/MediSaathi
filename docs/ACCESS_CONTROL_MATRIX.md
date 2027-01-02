# ACCESS_CONTROL_MATRIX.md — who can reach what, as implemented

**Document ID:** SEC-ACL-001
**Version:** 1.1
**Date:** 2026-12-27 (updated 2026-12-30)
**Scope:** `apps/web` (the product tier) and the FastAPI service boundary. The
FastAPI tier has no end-user identity; every route except `/healthz`, `/readyz`
and CORS preflight requires the shared service bearer key.
**Long-form context:** `docs/global-platform/SECURITY_ARCHITECTURE.md`

> **Read this first.** Every row below was read from the code on 2026-12-27.
> "Guard" means `guard()` in `src/lib/auth-gate.ts` ran and its `Response`
> branch was honoured. This matrix is a description, not a certification.

---

## 0. FastAPI tier service boundary

`apps/api` has no end-user identity or roles. Every route except `/healthz`,
`/readyz` and CORS preflight requires
`Authorization: Bearer <MEDISAATHI_API_KEY>`; the key must be at least 32
characters and an unset or short key fails closed with 503.
`MEDISAATHI_API_AUTH_DEV_OPEN=1` is an explicit local test/tool escape and must
never be set in a deployment. Compose still binds the API to loopback and the
web app does not call it. This is one shared service key, not per-user
authorisation; `apps/api/tests/test_api_auth.py` adds six tests. See
`docs/global-platform/SECURITY_ARCHITECTURE.md` §3.

---

## 1. Identities and roles

| Concept | Implementation | Evidence |
|---|---|---|
| Role vocabulary | `owner`, `admin`, `clinician`, `reviewer`, `caregiver`, `viewer` | `session.ts: ROLES` |
| Role validity | `isRole()` is the only reader whose result is trusted; an unknown stored value degrades to `viewer` | `session.ts: principalFromToken` |
| Anonymous | `currentPrincipal()` falls back to an **owner-role** principal with `authenticated: false`; `guard()` refuses it | `session.ts`, `auth-gate.ts` |
| Session token | 32 random bytes, base64url; only its SHA-256 is stored | `session.ts: newSessionToken`, `hashToken` |
| Cookie | `medisaathi_session`, `HttpOnly`, `SameSite=Lax`, `Secure` in production, path `/`, `maxAge` = 30 days | `api/auth/login/route.ts` |
| Expiry | idle 8 h, absolute 30 days, touched on use; revoked when `revokedAt` set | `session.ts` |
| Password | scrypt; login constant-work (dummy hash for unknown emails) | `password.ts`, `auth/login/route.ts` |

## 2. Authentication gate — which routes enforce it

The default is **enforce**. `authRequired()` is `MEDISAATHI_AUTH_DEV_OPEN !== "1"`;
only the literal `"1"` opens the surface, for the cold-clone demo and e2e.

| Route | Methods | Calls `guard()` | Note |
|---|---|---|---|
| `/api/verify` | POST | ✅ | patient data |
| `/api/plans` | GET, POST | ✅ | patient data |
| `/api/queue` | GET, POST | ✅ | patient data |
| `/api/queue/history` | GET | ✅ | patient data |
| `/api/queue/assign` | POST | ✅ | patient data (assignee user id) — `clinical_write` |
| `/api/queue/escalate` | POST | ✅ | patient review escalation flag — `clinical_write` |
| `/api/queue/comment` | GET, POST | ✅ | patient review comments — `read` / `clinical_write` |
| `/api/queue/reviewers` | GET | ✅ | org staff directory (id, email, role) — `clinical_write` |
| `/api/queue/resolved` | GET | ✅ | served-patient resolved-review records (terminal decision + transition attribution/role; no staff email) — `read` |
| `/api/billing/overview` | GET | ✅ | billing state — `admin` |
| `/api/audit` | GET | ✅ | admin-only, org-scoped audit events; `limit` clamp 1..200, exact `action` filter |
| `/api/audit/export` | GET | ✅ | admin-only, org-scoped JSON attachment; max 5,000 rows; `truncated` flag; `no-store` |
| `/api/audit/verify` | GET | ✅ | admin-only, caller-organisation audit hash-chain verification; structural result only, no metadata |
| `/api/ai/failures` | GET | ✅ | admin-only, org-scoped sanitized AI failure events (no content columns); max 200 |
| `/api/staff/invitations` | GET, POST | ✅ | staff invitations (list / create; raw token returned once on create) — `admin`; only an owner may invite an owner |
| `/api/staff/invitations/revoke` | POST | ✅ | revoke a pending invitation — `admin` |
| `/api/auth/accept-invite` | POST | ❌ | **public by necessity** — the single-use invitation token is the credential; under the `/api/auth/` prefix, same-origin proxy check applies; sets a session cookie on success |
| `/api/account/password` | POST | ✅ | own password — the authenticated principal's User id (`read` gate, service checks `authenticated`); current password required; revokes all sessions and clears the cookie |
| `/api/account/sessions` | GET | ✅ | own live sessions — `read` gate + service authenticated check; the current raw cookie must resolve to a live owned session; returns id/current/createdAt/lastSeenAt/expiresAt only |
| `/api/account/sessions/revoke` | POST | ✅ | revoke one other own session (`sessionId`) or all other live sessions (`allOthers: true`) — current session kept, 409 if targeted singly; foreign/missing 404; only the authenticated owner's sessions are reachable |
| `/api/staff/password-resets` | POST | ✅ | issue a one-time reset token — `admin`; owner-only when the target is an owner; org-scoped; raw token returned once |
| `/api/staff/users` | GET | ✅ | staff directory of the caller's organisation: id/email/role/disabledAt/isSelf only — `admin`; `canManage` is false for the anonymous dev-open principal |
| `/api/staff/users/role` | POST | ✅ | change a colleague's role — `admin` plus an authenticated actor; owner-only for owner accounts; self role change and last-active-owner removal refused; target sessions revoked |
| `/api/staff/users/status` | POST | ✅ | deactivate/reactivate a colleague — `admin` plus an authenticated actor; deactivation revokes sessions and pending reset tokens; self and last-owner guards; owner-only for owner accounts |
| `/api/org/settings` | GET, POST | ✅ | admin-only organisation name — GET returns the caller's org name; POST `{ name }` requires an authenticated actor, trims and validates 1–120 chars/no control characters, always updates the caller's org and audits `org.name_updated` with old/new name |
| `/api/auth/reset-password` | POST | ❌ | **public by necessity** — the single-use 30-minute reset token is the credential; no session is created; same-origin proxy check applies |
| `/api/doses/action` | POST | ✅ | patient data |
| `/api/family` | GET, POST | ✅ | patient data. `GET ?code=` is a **bearer-capability path**: a valid join code resolves that link's own patient across organisations without a session; no-code GET requires `read`. `POST acknowledge_by_code` accepts a valid code without a session, scoped to `link.patientId` and audited to the patient's organisation with `actorId: null`; all other POST actions require `care_write` |
| `/api/family/revoke` | POST | ✅ | revoke one caregiver link for the served patient — `care_write`; org/patient-scoped conditional update; foreign/missing/already-revoked id 404; audit `family.revoked` carries only the code hint |
| `/api/patients` | GET, POST | ✅ | patient registry — `clinical_write`; org-scoped list/create; create validates name/age/sex/contexts (contexts restricted to `CONTEXT_LABELS`, deduped) |
| `/api/patients/select` | POST | ✅ | set the active-patient HttpOnly cookie (`medisaathi_patient`) — `clinical_write`; same-organisation patient check; `scopeFor` re-verifies the cookie on every request |
| `/api/reminders` | GET, POST | ✅ | patient data |
| `/api/analytics` | GET | ✅ | patient data |
| `/api/analytics/org` | GET | ✅ | organisation-level aggregate counts (no patient identifiers) — `read`; org from principal; `days` default 30, clamp 1..365 |
| `/api/analytics/org/export` | GET | ✅ | organisation-level aggregate CSV attachment (no patient identifiers) — `read`; org from principal; `days` default 30, clamp 1..365; `no-store` |
| `/api/analytics/reviewers` | GET | ✅ | admin-only org-scoped reviewer workload counts (staff email/role, no patient identifiers) — `admin`; `days` default 30, clamp 1..365 |
| `/api/analytics/reviewers/export` | GET | ✅ | admin-only org-scoped reviewer workload CSV attachment (staff email/role; no patient identifiers) — `admin`; `days` default 30, clamp 1..365; `no-store` |
| `/api/copilot` | GET, POST | ✅ | patient data in context |
| `/api/metrics` | GET | ✅ | counts; now behind auth |
| `/api/seed` | POST | ✅ | demo reset, additionally flag-gated |
| `/api/evidence` | GET | ❌ | **public allowlist** — engine self-test + published numbers, e2e readiness probe |
| `/api/formulary/search` | GET | ❌ | **public allowlist** — published catalogue, no patient |
| `/api/status` | GET | ❌ | **public allowlist** — liveness, patient-free |
| `/api/auth/login`, `/api/auth/logout` | POST | ❌ | auth prefix — by definition |
| `/api/evals` | GET, POST | GET ❌ public / POST ✅ `admin` | GET returns the published labelled case list only (no patient data, no model call); POST runs the 70-case suite (up to 34 generation calls + 70 rubric-judge calls) and is an `admin` capability that refuses before reading the body; single-flight + reuse guard still bounds cost |
| `/api` | GET | ❌ | liveness message; no data, no model |

**What the gate refuses:** no cookie, a forged cookie, a revoked session, an
expired session, a session past its idle window, and any database error during
lookup (fail-closed). The proxy (`src/proxy.ts`) adds rate limits and a
cross-origin mutation check (403) but is **not** the authentication authority.
`POST /api/auth/login` has its own proxy bucket and budget
(`MEDISAATHI_RATE_LOGIN`, default 10 per 60 s, separate from the generic
write/read limits). It counts all login attempts, not only failures, and is
not an account lockout; per-client keys require `MEDISAATHI_TRUST_PROXY=1`.
Failed sign-ins write an actorless `auth.login_failed` audit row (normalized
email capped at 254 chars, organization id only when the account exists, never
the password/token); rows for unknown emails have null organisation and are not
exposed through the org-scoped audit read.

A static coverage test — `apps/web/tests/auth-gate.test.ts` — fails if a new
`route.ts` under `src/app/api` neither authenticates nor is on the explicit
public/exception list, if an allowlist entry names a route that no longer exists
(a stale grant), or if any route falls back to bare `guard()` instead of
`guardWith(capability)`. 16 tests.

## 3. Authorisation — role capabilities (provisional default)

**Implemented 2026-12-27.** Every guarded route now calls
`guardWith(capability)` instead of `guard()`, so authentication and the role
check cannot drift apart at a new write route. The policy lives as data in
`CAPABILITY_ROLES` (`src/lib/auth-gate.ts`):

| Capability | Roles allowed | Routes |
|---|---|---|
| `read` | owner, admin, clinician, reviewer, caregiver, viewer | analytics, analytics/org, copilot, metrics, plans GET, queue GET, queue/history, queue/comment GET, family GET, reminders GET, account/password (own password; service requires a real authenticated user) |
| `care_write` | owner, admin, clinician, reviewer, caregiver | doses/action, family POST, family/revoke, reminders POST |
| `clinical_write` | owner, admin, clinician, reviewer | verify, plans POST, queue POST (resolve), queue/assign, queue/comment POST, queue/reviewers, patients GET/POST, patients/select |
| `admin` | owner, admin | seed (demo reset), billing/overview, staff/invitations (GET/POST), staff/invitations/revoke, staff/password-resets, audit, audit/export, ai/failures |

Refusal is `403 {"ok":false,"error":"forbidden for this role"}` — distinct from
the gate's `401`, so a client can tell "not logged in" from "not permitted".
A principal whose stored role is unrecognised is degraded to `viewer` by
`principalFromToken`, so it can read but not write.

**This policy is a provisional engineering default, not a clinical or
professional determination.** Which role may approve a prescription, resolve a
pharmacist queue or act for a patient is a professional-responsibility question
that needs human sign-off; the table above is the conservative starting point
and changing it is a reviewable one-line diff. The anonymous/demo principal is
role `owner`, so the dev-open demo and e2e surface are unaffected.

**Not claimed:** MFA/SSO, per-object ACLs, segregation-of-duties enforcement.

## 4. Tenant and patient isolation

- `Principal` always carries an `organizationId`. `scopeFor(principal)` filters
  `Patient` by `organizationId` — the only way a query reaches a patient.
- The product is modelled as **one served patient per organisation**
  (`findFirst` ordered by `createdAt`). Cross-tenant id supply cannot reach
  another org's row because the id is never taken from the request on that path;
  row-id-taking routes additionally require the row's patient to be in scope
  (`scopePatient()` convention, established SEC-003).
- SQLite has no row-level security. A future query that bypasses `scopeFor` is
  prevented by review and by tests, not by the database.
- Tests: `tests/tenancy.test.ts` (cross-organisation), `tests/ownership.test.ts`
  (cross-patient / direct object reference).

## 5. Cross-origin / CSRF

- Mutating `/api/*` requests with an `Origin` header not matching the host are
  rejected 403 by `src/proxy.ts` before the handler runs.
- Session cookie is `SameSite=Lax` and `HttpOnly`.

## 6. Public by design — the risk, stated

`GET /api/evals` returns the published labelled case list (no patient data, no
model call) and remains public. `POST /api/evals` runs the copilot eval suite
(model calls, up to 300 s) and is now an `admin` capability: it authenticates
and authorises before reading the body and records organisation/actor
attribution on its audit rows. `run-guard.ts` remains as an independent cost
control (single-flight + reuse window), not as a substitute for authentication.
The remaining exposure is a compromised admin session, or a deployment with
`MEDISAATHI_AUTH_DEV_OPEN=1` — already treated as an incident in
`docs/THREAT_MODEL.md` T18.

## 7. Change log

| Date | Change |
|---|---|
| 2026-12-27 | Initial matrix. Verified by reading routes; added `tests/auth-gate.test.ts` route-coverage gate. Role enforcement was confirmed absent. |
| 2026-12-27 (later, same day) | **Role enforcement implemented**, not merely recorded: `guardWith(capability)` + `CAPABILITY_ROLES` in `src/lib/auth-gate.ts`; all 11 guarded routes converted; 16 tests including a gate that fails if any route reverts to bare `guard()`. The capability table is a provisional engineering default — registered as **HRD-18** for professional-responsibility sign-off. |
| 2026-12-28 | **Threat T14 cost gate:** `POST /api/evals` now calls `guardWith("admin")` before reading the body; `GET` stays public (case list only, no model call). Audit rows (`evals.run`, `evals.failed`) carry organisation and actor attribution. New `tests/evals-gate.test.ts` (8 tests / 17 assertions) pins the 401/403 zero-model-call contract and the source ordering; `tests/limits.test.ts` cost laws still pass. |
| 2026-12-28 | **T6 login budget:** `POST /api/auth/login` gets its own proxy bucket (`l:`) and budget (`MEDISAATHI_RATE_LOGIN`, default 10 per 60 s; `_WINDOW`, default 60 s), separate from generic write/read limits. Counts all login attempts, not an account lockout; per-client keys require `MEDISAATHI_TRUST_PROXY=1`. Env examples, compose, deployment table and e2e-auth harness updated; tests in `proxy.security.test.ts`. |
| 2026-12-28 | **Failed-login audit:** failed `POST /api/auth/login` attempts write `auth.login_failed` audit rows with normalized email capped at 254 chars, reason `invalid_credentials`, actorId null; organizationId only when the account exists; no password/token. Existing auth e2e test extended in place (18 tests). |
| 2026-12-29 | **Staff lifecycle:** additive `User.disabledAt`; staff directory and role/status routes require admin, mutations an authenticated actor; owner-only for owner accounts; self and last-active-owner guards; deactivation revokes sessions/reset tokens and blocks login/session lookup; disabled users excluded from queue reviewers. Team tab Staff members UI. |
| 2026-12-29 | **Active sessions:** own live-session list and revoke-other/all-other routes require the authenticated owner's current raw cookie; current session kept (409 if targeted singly), foreign/missing 404, no token hash/raw token in responses, attributed audit. Account tab Active sessions section with skeleton loading. |
| 2026-12-29 | **Organisation settings:** admin-only `GET/POST /api/org/settings`; GET returns the caller's org name; POST `{ name }` requires an authenticated actor, trims/validates 1-120 chars/no control characters, updates only the caller's org and audits `org.name_updated` with old/new name; Team tab Organisation name form. |
| 2026-12-29 | **Queue escalation flag (P5-2):** additive `ConfirmQueueItem.escalatedAt`, `escalatedById` (`QueueEscalator`) and `escalationReason`; `POST /api/queue/escalate` (`clinical_write`) flags/clears a pending item with a trimmed 1-1000 char reason, same org/patient scope and anti-oracle 404, resolved 409, audit `queue.escalated`/`queue.escalation_cleared` without reason text; `/api/queue` returns the fields; Review console input/buttons. Flag only: no state/verdict/assignment change and no plan-unblock. |
| 2026-12-29 | **Organisation analytics CSV export (P5-3):** `GET /api/analytics/org/export?days=N` (`read`, same org scope and day clamp) returns a `text/csv` attachment with `no-store` and `nosniff`; aggregate rows only, RFC-4180 quoting and formula-prefix neutralisation; Insights `Download CSV` link. |
| 2026-12-29 | **Reviewer workload (P5-3):** admin-only `GET /api/analytics/reviewers?days=N` returns org-scoped aggregate `unassignedOpen` and per-clinical-reviewer `assignedOpen`/`resolvedInWindow` counts with a disabled flag; staff emails/roles are visible only to owner/admin; no patient identifiers or review reasons; Team pane. Auth e2e proves viewer/caregiver/clinician 403 and owner 200. |
| 2026-12-29 | **Resolved review records:** read-only `GET /api/queue/resolved` (`read`, served-patient scope) returns terminal queue decisions joined to matching confirmed/rejected transitions with actor/actorId/same-org actorRole/note and resolved brand; terminal rows without a transition are omitted; no staff email; Review console Resolved reviews section refreshes after resolution. |
| 2026-12-29 | **Export self-auditing:** `GET /api/audit/export` writes `audit.exported` (org/actor, limit, actionFilter, count, truncated; no patient data); `GET /api/analytics/org/export` writes `analytics.org_exported` (org/actor, windowDays, format). Team Audit activity adds a `Download audit export` link. |
| 2026-12-30 | **Reviewer workload CSV export (P5-3):** admin-only `GET /api/analytics/reviewers/export?days=N` returns a tidy `section,metric,key,value` attachment with `no-store`/`nosniff`, formula-neutralised reviewer rows/turnaround and no patient data; writes `analytics.reviewer_workload_exported` audit event with org/actor/windowDays/format; Team panel adds a `Download reviewer CSV` link. |
| 2026-12-30 | **Organisation branch registry (P5-1/P5-9):** additive `Branch` table (org-scoped unique name, cascade delete); admin-only `GET/POST/PATCH /api/org/branches`, authenticated writes, trim/1-80/control-char validation, duplicate 409, foreign/missing 404, audit `org.branch_created`/`org.branch_renamed`; Team tab Branches list/create form. No staff/patient assignment or branch-scoped access yet. |
| 2026-12-30 | **Audit hash chain (P3-14):** audit writes now append to a per-organisation SHA-256 chain with a transactionally maintained head; legacy rows stay unhashed and readable; admin-only `GET /api/audit/verify` returns structural findings only. Detects content tamper, link insertion/deletion and tail truncation, but has no external head anchor or scheduled alerting. See `docs/AUDIT_INTEGRITY.md`. |
