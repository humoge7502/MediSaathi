# SECURITY_TEST_REPORT.md — what was tested, and what was not

**Document ID:** SEC-REPORT-001
**Version:** 1.8
**Date:** 2026-12-27 (updated 2026-12-30)
**Companion docs:** `docs/ACCESS_CONTROL_MATRIX.md`, `docs/THREAT_MODEL.md`

> This report exists so that "security verified" is never claimed on evidence
> it does not have. It lists the automated tests that attempt the attacks the
> mandate names, distinguishes what runs in CI from what does not, and names the
> tests that do NOT exist.

---

## 1. What was run this pass

| Check | Command | Result |
|---|---|---|
| Python lint | `ruff check apps/api packages/contracts eval tools` | clean (last re-run 2026-12-27) |
| Python tests | `pytest apps/api -q` | **682 passed** (was 584 before `test_rate_store.py` +16; +6 strata register; +7 data-room index; +5 governance files; +3 retention report; +6 env reference 2026-12-31) |
| Web typecheck | `bun run typecheck` | exit 0 |
| Web lint | `bun run lint` | exit 0 |
| Web tests | `bun run test` (`--isolate=global`) | **884 passed / 64 files** (13,552 assertions) |
| Cross-engine parity | `python eval/parity/parity.py`, `bun run parity` | 164/164, law v13 |
| CI on PR #1 head `568a441` | GitHub Actions `52162131144` | success — all 6 jobs including `container` and `web-e2e` (Playwright + axe) |
| Auth-enforced HTTP e2e | `bunx playwright test --config playwright.auth.config.ts` | **18 passed** (2026-12-28; 15 HTTP-only tests plus three browser flows: login page → Account tab, reset page → login → Account tab, and invitation) against the production standalone build on `:3458` with `MEDISAATHI_AUTH_DEV_OPEN` **unset**, throwaway DB `db/e2e-auth.db`; wired into the CI `web-e2e` job |

`pip-audit` and `bun audit` run in CI and passed on that head. gitleaks secret
scan passed. Container smoke passed.

**Not run this pass:** a penetration test, an independent code audit, an
accessibility re-audit by hand, a backup/restore drill, load/performance test.

---

## 2. Attack attempts covered by automated tests

| Attack class (mandate) | Test file | Notes |
|---|---|---|
| Unauthenticated access to a patient-data route | `apps/web/tests/auth-gate.test.ts` (new) | pure policy + **static route coverage**: every `route.ts` under `src/app/api` must call `guard()` or be a named public/exception; allowlist entries must exist |
| API-tier service authentication | `apps/api/tests/test_api_auth.py` (6 tests) | `/healthz` and `/readyz` public; every other route (including docs, metrics and a consent mutation) requires `Authorization: Bearer`; valid key opens; malformed/wrong key rejected without echoing secrets; unset/short key fails closed 503; explicit dev-open escape; CORS preflight allowed. One shared service key, not per-user identity/roles. |
| Auth default inversion | `auth-gate.test.ts` | unset → enforce; only literal `"1"` opens |
| Public-path prefix bypass | `auth-gate.test.ts` | `/api/evidence/private` is not public |
| Cross-patient access (direct object reference) | `apps/web/tests/ownership.test.ts` | dose action, plans, queue read/work-list/history/resolve; foreign id → same 404 as missing. **2026-12-30 (P3-15)**: NULL-owner legacy prescriptions are never claimable by any patient/tenant scope; `/api/plans` returns the same 404 as missing, leaves `patientId`/`claimedAt` null and writes no plan; same-patient missing-stamp repair remains a control. Focused ownership/tenancy/api/limits suites 69/69 (209 assertions). |
| Cross-organisation access | `apps/web/tests/tenancy.test.ts` | two orgs on one DB; routes go through `scopeFor()` |
| Multi-patient selection (org-scoped) | `apps/web/tests/patients.test.ts` (4 tests / 42 assertions), `e2e-auth/auth.spec.ts` (owner test extended in place), `e2e/product.spec.ts` | clinical roles only for `/api/patients` and `/api/patients/select`; list/create/select org-scoped; invalid name/age/sex/contexts 400; foreign patient 404; viewer 403; active-patient cookie is HttpOnly and re-verified in `scopeFor`; real HTTP create → select → `/api/patients` active id → `/api/plans` returns new patient; product UI creates/selects; WCAG reflow and dark axe cover Patients |
| Forged / revoked / expired / idle session | `apps/web/tests/session.test.ts` (new) | drives the real `principalFromToken` against a temp Prisma SQLite DB: valid token resolves; forged resolves null; revocation (per-token and per-user) resolves null; expired / idle-beyond-cap resolves null; stored hash is not the raw token; a valid lookup slides `lastSeenAt`. **HTTP 401 path also covered** by `e2e-auth/auth.spec.ts` (18 tests) |
| Privilege escalation | `apps/web/tests/auth-gate.test.ts`, `auth-gate-decisions.test.ts` (13) | role-policy tests (viewer cannot write; caregiver cannot do clinical writes or admin; clinician/reviewer cannot admin; owner/admin allow all) plus a gate failing if any route reverts to bare `guard()`. Unit-level 403 decision path via injected `GateDeps`; **HTTP-level role tests exist** (`e2e-auth/auth.spec.ts`). **Policy is provisional (HRD-18)** |
| CSRF / cross-origin mutation | `apps/web/tests/proxy.security.test.ts` (6 new P3-17 tests), `apps/web/e2e-auth/auth.spec.ts` | mismatched `Origin` rejected; cookie-authenticated mutation requires matching `Origin` or `Sec-Fetch-Site: same-origin\|none`; missing metadata with a session cookie is refused 403; sibling `same-site`/`cross-site` refused; cookie-less non-browser calls remain allowed; auth E2E fixture carries an explicit same-origin Origin; 18/18 auth HTTP/browser tests pass including cross-origin rejection. No dedicated CSRF-token path. |
| Oversized / malformed body | `apps/web/tests/limits.test.ts`; `apps/api/tests/test_redteam.py` | bounded streaming read; 413 envelope |
| Oversized / malformed upload | `apps/api/tests/test_redteam.py` | MIME allowlist, signature agreement, streaming cap |
| Injection | `apps/api/tests/test_redteam.py`; Prisma parameterisation | prompt-injection containment asserted for copilot |
| Unauthorised export | `apps/api/tests/test_export_consent.py` | FHIR export refuses unverified reads; consent gate |
| Unauthorised caregiver access | `apps/web/tests/family.test.ts`, `ownership.test.ts` | codes shown once; cross-patient row refused; code-file audit hints. **2026-12-28**: a code resolves its own patient across organisations (not the default org's first patient); `acknowledge_by_code` scopes the update to `link.patientId` and audits to the patient's organisation with `actorId: null`; 4 new tests |
| Caregiver link revocation | `apps/web/tests/family.test.ts` (3 new tests, file 21 tests / 294 assertions), `e2e/product.spec.ts` family journey | `POST /api/family/revoke` (`care_write`, patient/org-scoped) sets `revokedAt`; revoked code refused for `GET ?code` and `acknowledge_by_code`; hidden from patient list; foreign/missing/already-revoked id 404; audit `family.revoked` carries only the code hint. Product e2e revokes the minted code and confirms `GET ?code` → 403 |
| Concurrent dose actions (double-dose guardrail integrity) | `apps/web/tests/family.test.ts` (2026-12-28) | two concurrent `taken`/`skipped` requests and two concurrent `taken` requests on the guardrail-skip branch: exactly one wins, one escalation event, the loser returns `already_acted`; conditional `updateMany` claim |
| Secret leakage | gitleaks in CI; env-hygiene test (`env-hygiene.test.ts`) | tests that `.env.example` holds no real secret |
| Rate limiting | `test_redteam.py`, `proxy.security.test.ts`, `test_rate_store.py` (16), `rate-config.test.ts` (6, new), `rate-store.test.ts` (5, new) | **Both tiers**: optional same-host SQLite shared store (`MEDISAATHI_RATE_STORE=sqlite` + secret ≥16). API uses `rate_store.py`; web uses Prisma `RateLimitHit` with HMAC buckets, a single atomic `INSERT ... SELECT ... WHERE count < limit`, 20-concurrent-calls → exactly-limit test, and a periodic stale-row sweep. Default remains in-memory; store failure falls back to memory for a 30 s cooldown. Standalone production-build smoke: 3 reads 200, next two 429, 3 HMAC rows persisted. **Still no cross-host store (Redis)** |
| HTTP-level authentication and role boundary | `apps/web/e2e-auth/auth.spec.ts` (18, new) via `playwright.auth.config.ts` | real HTTP requests against the auth-enforced production build: public endpoints 200; protected reads/writes 401 `authentication required`; forged cookie 401; expired session row 401; live session 200 then revoked row 401; wrong password and unknown email return the identical 401 body; login sets HttpOnly SameSite=Lax cookie and never echoes password/token; viewer read 200 and 403 `forbidden for this role` on care/clinical/admin writes and billing overview; caregiver reaches care writes (400 from handler) but gets 403 on clinical/admin; clinician reaches clinical writes but 403 on admin; owner reads billing overview; logout revokes server-side (old cookie replayed → 401); cross-origin mutation 403 before the handler; **password change** (wrong current refused, success revokes old cookie and old password, new password logs in); **admin-issued reset** (issuance revokes target session, public acceptance works, old password refused, new password logs in, token replay 409); **login page** (axe scan; signs in and opens the Account tab); **reset page** (axe scan; public reset → login page → Account tab); **invitation flow**: owner creates an invitation via `POST /api/staff/invitations`, a fresh browser opens `/invite/<token>` (axe: no serious/critical), sets a password, sees the accepted status, the new clinician session gets 200 from `/api/metrics`, and the user exists in the inviting org with role `clinician` |
| Password change and admin-issued reset | `apps/web/tests/account-security.test.ts` (10 tests / 78 assertions), `e2e-auth/auth.spec.ts` (2 API HTTP tests + 2 browser tests) | current-password check; shared policy; password change revokes all sessions; admin-only hashed 30-minute reset token returned once; owner-only for owner accounts; org-scoped 404 for foreign/unknown targets; reissue revokes old token; acceptance revokes sessions/other tokens and creates no session; replay 409; no token/password in audit metadata. UI: `/login`, `/reset/[token]`, workspace Account tab, Team Password reset section. See `docs/PASSWORD_MANAGEMENT.md` |
| Audit attribution | `apps/web/tests/audit-attribution.test.ts` (3, new), `tests/queue-review.test.ts` | guarded routes `verify`, `plans`, `family`, `reminders`, `seed` write audit rows with `{organizationId, actorId}` (actorId = session user or NULL on the demo path); queue route attribution covered with an authenticated principal in `queue-review.test.ts`; `actorId` in `QueueTransition` tested there too. `evals` remains unauthenticated by design; older audit rows stay unattributed |
| Staff invitations | `apps/web/tests/staff-invitation.test.ts` (18) | raw token returned once and stored only as SHA-256; admin-only create/list/revoke; only an owner may invite an owner; clinician (non-admin) 403; org-scoped listing/revocation (foreign id 404); single-use acceptance (replay/concurrent claim 409); expired/revoked token generic 400; weak/email-as-password 400 without burning the invitation; acceptance creates a scrypt-hashed user in the inviting org and a working session (`principalFromToken`); audit attribution. Not covered: concurrent acceptance across processes; HTTP-level acceptance with cookie; UI/email (absent) |
| Audit read/export and AI-failure monitoring | `apps/web/tests/audit-query.test.ts` (6 tests / 47 assertions), `e2e-auth/auth.spec.ts` (extended in place), `e2e/team.spec.ts` | admin-only, org-scoped list/export; corrupt metadata flagged; exact action filter; limit clamps; export truncation and attachment headers; export writes an attributed `audit.exported` row (filter, count, truncated; no patient data); non-admin 403; AI-failure view org-scoped and content-free. HTTP e2e asserts viewer 403 and owner 200 on `/api/audit`, `/api/audit/export`, `/api/ai/failures`. Team panel now renders read-only Audit activity and AI failure log sections (last 20; no metadata values; Team e2e axe covers them) plus a Download audit export link. No dashboard/alerting (audit chain added in the next-but-one row) |
| Web AI model pin / egress guard | `apps/web/tests/ai-model-config.test.ts` (4 tests / 28 assertions) | `MEDISAATHI_AI_MODEL` missing/invalid fails closed; static call-site law asserts all three `z-ai-web-dev-sdk` chat calls (copilot/extraction/eval judge) pass an explicit `model` and reference the egress guard |
| Eval run cost gate (T14) | `apps/web/tests/evals-gate.test.ts` (8 tests / 17 assertions), `tests/limits.test.ts` (17) | `POST /api/evals` is an `admin` capability and refuses before reading the body; an unauthorised or wrong-role caller buys zero model calls; authorised call reaches the suite once; `GET` returns only the public labelled case list |
| Login rate budget (T6) | `apps/web/tests/proxy.security.test.ts` (+2 tests) | `POST /api/auth/login` gets its own proxy bucket and `MEDISAATHI_RATE_LOGIN` budget (default 10/60 s); a fresh proxy admits 3, refuses the 4th with 429, and leaves the generic bucket separate; production default/source check |
| Failed-login audit | `apps/web/e2e-auth/auth.spec.ts` (existing test extended) | wrong-password and unknown-email attempts each write an `auth.login_failed` audit row with normalized email, reason, actorId null; organizationId only for the existing account; password/token absent from metaJson |
| Staff lifecycle management | `apps/web/tests/staff-management.test.ts` (8 tests / 80 assertions), `apps/web/e2e-auth/auth.spec.ts` (owner/viewer checks extended; 18 tests) | admin-only org-scoped directory; role change/deactivation revokes sessions; disabled account refused at login/session lookup/createSession; reset tokens revoked; self/last-active-owner guards; owner-only management; foreign/missing targets 404 |
| Active-session management (T5) | `apps/web/tests/session-management.test.ts` (4 tests / 34 assertions), `apps/web/e2e-auth/auth.spec.ts` (owner + Account-tab tests extended; 18 tests) | own live sessions only; raw cookie re-verified; no token hash/raw token returned; current kept and self-target 409; foreign/missing 404; `allOthers` keeps current and does not touch another user; audit |
| Organisation settings admin boundary (P5-7) | `apps/web/tests/org-settings.test.ts` (4 tests / 35 assertions), `apps/web/e2e-auth/auth.spec.ts` (owner/viewer tests extended; 18 tests) | admin-only org-scoped read; authenticated-admin update; trimmed 1-120 chars/no control chars; audit old/new name with actor; dev-open read-only; missing org 404 |
| Queue escalation flag boundary (P5-2/P5-8) | `apps/web/tests/queue-review.test.ts` (5 new escalation tests; file now 28 tests / 141 assertions), `apps/web/e2e/review-workflow.spec.ts` | pending-only flag with trimmed 1-1000-char reason; non-boolean/missing/too-long/control-character 400; missing/foreign/unclaimed share the 404; resolved 409; state/assignment unchanged and plan still blocked; attributed `queue.escalated`/`queue.escalation_cleared` audit without reason text; Review console flag/clear and axe pass; flag-only, no routing/case workflow |
| Organisation analytics CSV export boundary (P5-3) | `apps/web/tests/org-analytics.test.ts` (16 tests / 90 assertions), `apps/web/e2e/product.spec.ts` | `read` capability; org scope; days fallback/clamp; `text/csv` attachment; `cache-control: no-store` and `nosniff`; aggregate rows only (no patient/staff/reason data); RFC-4180 quoting and formula-prefix neutralisation; Insights link visible and route header asserted; export writes `analytics.org_exported` with org/actor/windowDays/format |
| Reviewer workload admin boundary (P5-3) | `apps/web/tests/org-analytics.test.ts` (18 tests / 106 assertions), `apps/web/e2e-auth/auth.spec.ts` (viewer/caregiver/clinician 403; owner 200), `apps/web/e2e/team.spec.ts` (temporary reviewer, Median turnaround column, Download reviewer CSV link) | `admin` capability; org-scoped reviewer list; assigned-open, resolved-in-window and per-reviewer turnaround statistics under the same in-window transition law; disabled flag; non-clinical users excluded; unassigned-open count; no patient identifiers; reviewer-workload CSV export with formula neutralisation and attributed `analytics.reviewer_workload_exported` audit event; auth e2e proves role boundary; Team panel axe passes |
| Resolved review record boundary | `apps/web/tests/queue-review.test.ts` (31 tests / 152 assertions), `apps/web/e2e/product.spec.ts` | `read` capability; served-patient scope (foreign caller gets empty); terminal queue row joined to matching confirmed/rejected transition; terminal row without transition omitted; attribution/role from same-organisation user only; no staff email; Review console Resolved reviews region asserted after resolution |
| Organisation branch registry boundary (P5-1/P5-9) | `apps/web/tests/org-settings.test.ts` (4 branch tests; file 8 tests / 75 assertions), `apps/web/e2e-auth/auth.spec.ts` (viewer/caregiver/clinician 403; owner 200), `apps/web/e2e/team.spec.ts` (temporary branch row) | `admin` capability; organisation from principal; writes require authenticated actor; org-scoped unique names; duplicate 409; foreign branch 404; create/rename audit with org/actor; no patient data; Team branch list/form axe passes |
| Audit hash-chain integrity (P3-14) | `apps/web/tests/audit-chain.test.ts` (8 tests / 86 assertions) | per-organisation SHA-256 chain, legacy rows stay unhashed; central `audit()` helper; content and head tamper; deleted middle link; truncated tail; unsigned insertion; 12 concurrent local appends contiguous; empty chain reported absent; admin verify route org-scoped and structural only; clinician 403 at the service. No external head anchor, scheduled verification or alerting — see `docs/AUDIT_INTEGRITY.md` |
| Population-gate safety control | `apps/api/tests/test_population_gate.py` (34), `apps/web/tests/population-gate.test.ts` (23) | not a security test but the patient-safety fail-closed law || Caregiver bearer join-code hardening (P3-16) | `tests/family.test.ts` (+2 tests), `tests/proxy.security.test.ts` (+3 tests), `e2e/product.spec.ts` (family journey) | 26-symbol rejection-sampled CSPRNG token (~128.9 bits, vs 6 symbols / 29.7 bits); fixed 6-character hints; GET accepts only `Authorization: Bearer` and rejects `?code` with 400; the proxy adds a per-code sliding window (20/60 s) keyed by SHA-256 on top of the per-client read limit; legacy short codes are rejected and hidden, rows retained for operator reissue; focused suites 83/83 (579 assertions); full web 820 / 53 files / 12 760 assertions. |

## 3. What is NOT tested (gaps, deliberately named)

1. **The 401/403 decision paths are now unit-tested with a simulated request scope** —
   `apps/web/tests/auth-gate-decisions.test.ts` (13 tests, 2026-12-27) injects
   `GateDeps` into `guard()` / `guardWith()` and asserts: no session → 401
   `authentication required`; `requirePrincipal` throwing → 401 (fail closed);
   unauthenticated principal → 401; valid principal returned unchanged;
   no-request-scope and `MEDISAATHI_AUTH_DEV_OPEN=1` → anonymous owner;
   `viewer` → 403 on care_write/clinical_write/admin but allowed read;
   `caregiver` care_write yes, clinical/admin 403; `clinician` clinical yes,
   admin 403; owner everything; auth runs before role (401 not 403);
   request id echoed.
   ~~Still missing: an HTTP-level test with a forged/expired/revoked cookie
   against a live server~~ — **covered 2026-12-28** by
   `apps/web/e2e-auth/auth.spec.ts` (18 tests, `playwright.auth.config.ts`,
   CI step in `web-e2e`): real HTTP requests against the production standalone
   build with `MEDISAATHI_AUTH_DEV_OPEN` unset, on its own throwaway database.
   The suite is self-contained: `scripts/auth-e2e-server.mjs` runs
   `prisma db push`, seeds one org and six fixture accounts (no patient data),
   then starts the server; the spec creates expired/revoked/live session rows
   with Prisma. Verified locally 18/18 on 2026-12-28; CI runs the step in
   `web-e2e`.
2. ~~`principalFromToken` expiry/revocation logic (unit)~~ — **covered 2026-12-27** by `apps/web/tests/session.test.ts` (8 tests).
3. **Session fixation / token entropy** (property test absent; 32 random bytes
   is the argument, not a measurement).
4. **Role-based authorisation over HTTP** — ~~no test yet drives a real HTTP
   request as a `viewer` role~~ — **covered 2026-12-28** by
   `apps/web/e2e-auth/auth.spec.ts`: viewer 200 on read, 403 on care / clinical
   / admin writes and billing overview; caregiver and clinician boundaries
   through real HTTP; owner admin read 200. Policy remains **provisional
   (HRD-18)**.
5. ~~**Backup and restore** — no test, no runbook.~~ **Partially covered**:
   `tools/backup_sqlite.py` (9 tests in `apps/api/tests/test_backup_sqlite.py`)
   still covers synthetic WAL backup/verify/restore/tamper detection, and now
   provides `drill`: throwaway backup → verify → restore, then compare schema,
   row counts, order-independent data digests and foreign-key violations.
   `apps/web/tests/backup-restore.test.ts` (2 tests / 25 assertions) runs the
   drill against the real Prisma schema with synthetic records and reads the
   restored copy through PrismaClient. No scheduled/off-host/encrypted backup,
   backup access control, retention/RPO/RTO or real-data restore drill.
6. **Data retention and deletion** — absent; privacy decision open.
7. **Encryption at rest** — absent.
8. **Shared rate limiting** — **both tiers covered for same-host / shared-DB
   deployments (2026-12-28)**: `MEDISAATHI_RATE_STORE=sqlite` with
   `MEDISAATHI_RATE_KEY_SECRET` (≥16 chars) shares one budget across worker
   processes sharing the tier's SQLite database. The web implementation is
   `src/lib/rate-config.ts` + `src/lib/rate-store.ts` + Prisma `RateLimitHit`
   (11 tests plus a standalone HTTP smoke: 3×200 then 429). Still open: no
   cross-host store (Redis etc.), and the default remains per-process memory
   when the opt-in is not configured (SEC-005 / TD-18).
9. **Audit chain limits** — new audit rows are per-organisation SHA-256 chains
   with a committed head (2026-12-30), and `GET /api/audit/verify` reports
   structural tamper/truncation findings. The chain and head share the SQLite
   database, so a full database administrator can rewrite both; there is no
   external head anchor, scheduled verification or alerting. Appends remain
   best-effort under database failure. Legacy rows remain unhashed. See
   `docs/AUDIT_INTEGRITY.md`.

## 4. Honest status

- **Authentication enforcement**: implemented, route coverage now tested,
  and exercised over real HTTP against an auth-enforced production build
  (anonymous / forged / expired / revoked / logout-revoked, 2026-12-28).
- **Multi-patient selection (2026-12-28)**: `scopeFor` honours an active-patient
  HttpOnly cookie for owner/admin/clinician/reviewer, re-verified against the
  caller's organisation; `/api/patients` + `/api/patients/select` and the
  workspace Patients tab support list/create/switch. Viewer/caregiver keep the
  legacy first-patient scope; per-patient assignment is not built.
- **Caregiver bearer paths (2026-12-28)**: `GET /api/family?code=...` resolves
  the code's own patient and events across organisations; `acknowledge_by_code`
  is a valid-code bearer action; all other `POST /api/family` actions remain
  behind `guardWith("care_write")`.
- **Caregiver revocation (2026-12-28)**: each active link can be revoked
  through `POST /api/family/revoke`; revoked codes are refused on read and
  acknowledgement, disappear from the patient list, and the action is audited
  with a code hint only. No code-expiry policy yet.
- **Dose-action integrity (2026-12-28)**: concurrent dose actions are claimed
  atomically; tests cover both the ordinary and guardrail-skip branches.
- **Shared rate limiting (2026-12-28)**: both tiers have an opt-in same-host
  SQLite shared limiter; the web path is verified by config/store tests and a
  standalone HTTP smoke (3×200 then 429). Default remains memory; no
  cross-host Redis store exists yet.
- **Password lifecycle (2026-12-28)**: self-service change-password with
  current-password verification and session revocation; admin-issued hashed,
  expiring, single-use reset tokens; public reset acceptance. UI now includes
  `/login`, `/reset/[token]`, the workspace Account tab and the Team Password
  reset section. No email delivery yet — see `docs/PASSWORD_MANAGEMENT.md`.
- **Audit / monitoring read APIs (2026-12-28)**: admin-only, org-scoped
  `/api/audit` and `/api/audit/export`, plus `/api/ai/failures` for the
  content-free AI failure log. The Team panel now shows read-only Audit
  activity and AI failure log sections (last 20; no metadata values). No
  dashboard or alerting. New audit rows are per-organisation hash chains with
  admin-only `GET /api/audit/verify` (2026-12-30); the chain is tamper-evident
  but not externally anchored or monitored.
- **Authorisation per role**: implemented as a **provisional** capability policy
  (`guardWith()`, `CAPABILITY_ROLES` in `src/lib/auth-gate.ts`) on all guarded
  routes (12 since the billing overview route); role policy tests, decision-path
  tests and HTTP-level role tests exist; **awaiting product/clinical sign-off
  (HRD-18)**.
- **Security verification of the whole product**: NOT done — this pass added
  one static coverage gate and three documents; it did not perform a full
  audit. Do not describe the product as security-certified or compliant with any
  standard.

## 5. Change log

| Date | Change |
|---|---|
| 2026-12-27 | Initial report. Added `tests/auth-gate.test.ts` (10 tests): enforce-by-default, exact allowlist, static route coverage. Documented the missing 401 path test. |
| 2026-12-27 | v1.1: RBAC `guardWith()` + `CAPABILITY_ROLES` on 11 guarded routes; `auth-gate-decisions.test.ts` (13) via injected `GateDeps`; `session.test.ts` (8) against a temp Prisma DB; backup tool + 7 tests; counts refreshed to API 599 / web 610 (33 files); optional shared SQLite limiter for the API tier (`test_rate_store.py`, 16). HTTP-level auth/role tests, encryption at rest, retention and cross-host limiter still open. |
| 2026-12-28 | v1.4: workspace **Team** tab (`src/components/app/team.tsx`) for admin invitation create/list/revoke with the one-time link shown once; roles vocabulary moved to client-safe `src/lib/roles.ts` (session re-exports it); tenth pinned writer; `e2e/team.spec.ts` (create → link → axe → revoke) passed locally; Team added to product and wcag22 tab loops. Open: email delivery, organisation registration/branches, multi-patient, encryption at rest, retention, web-tier shared limiter. |
| 2026-12-28 | v1.3: public invitation acceptance page `/invite/[token]` (`src/components/invite-accept.tsx`) + `robots: noindex`; ninth UI writer added to the pinned status-law set. Auth-enforced e2e gains test 14 (owner invites via API → fresh browser accepts at `/invite/<token>` with axe scan → new clinician session works → user in inviting org); suite 14 passed locally; auth config timeout 120 s. Still open: admin invite UI, email delivery, invitation-flow HTTP-only checks for revoke/expiry over HTTP (service-level tested), encryption at rest, retention, shared web-tier limiter. |
| 2026-12-28 | v1.2: **HTTP-level auth e2e** added — `apps/web/e2e-auth/auth.spec.ts` (14 tests, `playwright.auth.config.ts`, CI step in `web-e2e`; production build, auth enforced, own throwaway DB). Closes the "no HTTP test of forged/expired/revoked cookie" and "no HTTP role test" gaps; session fixation/token entropy, encryption at rest, retention, shared web-tier limiter remain open. Counts refreshed to API 600 / web 632 (34 files). |
| 2026-12-28 | v1.5: caregiver join-code resolution across organisations, bearer `acknowledge_by_code`, and atomic dose actions (conditional pending-state claim). 4 new tests in `tests/family.test.ts`; full web suite 699 / 39 files / 11 589 assertions. API 600 unchanged. |
| 2026-12-28 | v1.6: opt-in shared SQLite web-tier rate limiter (`MEDISAATHI_RATE_STORE=sqlite` + HMAC key secret). New `RateLimitHit` model, `rate-config.ts`, `rate-store.ts`, async proxy wiring, memory fallback, 11 new tests; standalone HTTP smoke passed (3×200 then 429, HMAC rows persisted). Full web suite 710 / 41 files / 11 886 assertions. Cross-host store still open. |
| 2026-12-28 | v1.7: password change (`/api/account/password`), admin-issued password reset (`/api/staff/password-resets`) and public reset acceptance (`/api/auth/reset-password`). New `PasswordResetToken` model, `account-security.ts`, shared email/password-policy helpers, 10 new service/route tests and 2 new auth-e2e HTTP tests (suite 16). Full web suite 720 / 42 files / 11 964 assertions. No email/UI yet. |
| 2026-12-28 | v1.8: password-management UI — `/login` page, `/reset/[token]` page, workspace Account tab (password change + sign-out), Team Password reset section. Status writer pin updated to 13 writer files; product/WCAG/theme loops include Account. Auth e2e suite 18 passed (2 new browser flows with axe scans); affected main suites (product/team/WCAG/theme) 43 passed. Unit suite 720 / 42 files / 11 981 assertions (+17 writer-law assertions). No email delivery yet. |
| 2026-12-28 | v1.9: admin audit read/export (`/api/audit`, `/api/audit/export`) and AI-failure read API (`/api/ai/failures`), all admin-only and org-scoped. New `audit-query.ts` and `audit-query.test.ts` (6 tests / 44 assertions); auth-e2e viewer/owner assertions extended in place. Unit suite 726 / 43 files / 12 025 assertions. No UI/dashboard, alerting or tamper-evidence chain. |
| 2026-12-28 | v1.10: revocable caregiver links — `CaregiverLink.revokedAt`, fail-closed checks on `GET ?code` and `acknowledge_by_code`, `POST /api/family/revoke`, Family panel Revoke button, invalid/revoked code error state. 3 new `family.test.ts` cases (file 21 tests / 294 assertions); product e2e family journey now revokes and asserts 403. Unit suite 729 / 43 files / 12 046 assertions. No code expiry yet. |
| 2026-12-28 | v1.11: Team panel read-only Audit activity and AI failure log sections, loaded with invitations; Team e2e asserts headings and axe-scans them; WCAG reflow still passes. Unit suite unchanged at 729 / 43 files / 12 046 assertions; Team + WCAG browser suites 17 passed. No monitoring dashboard/alerting/tamper-evidence. |
| 2026-12-28 | v1.12: multi-patient registry — `scopeFor` active-patient HttpOnly cookie (owner/admin/clinician/reviewer, re-verified against org); `src/lib/patients.ts`; `GET/POST /api/patients` and `POST /api/patients/select`; workspace Patients tab; 4 new `patients.test.ts` tests (42 assertions); auth-e2e owner test extended in place; product e2e creates/selects a patient; Patients added to WCAG/theme loops (aria-label fixed after axe mismatch). Unit suite 733 / 44 files / 12 097 assertions. No per-patient assignment/consent/edit/delete. |
| 2026-12-28 | v1.13: required web AI model pin — `MEDISAATHI_AI_MODEL` is sent as the explicit request model for copilot, extraction and eval judge; unset/invalid fails closed; eval judge honours egress kill switch. New `ai-model-config.test.ts` (4 tests / 28 assertions); full web suite 737 / 45 files / 12 125 assertions. Deployed model identifier/version/hash remains unrecorded. |
| 2026-12-28 | v1.14: eval run cost gate (T14) — `POST /api/evals` requires `admin`, refuses before body read, zero model calls on 401/403; `GET` remains public case list; audit attribution. New `evals-gate.test.ts` (8 tests / 17 assertions); limits 17 tests; web 745 / 46 files / 12 142 assertions. |
| 2026-12-28 | v1.15: login-specific proxy rate budget (T6) - separate l: bucket for POST /api/auth/login with MEDISAATHI_RATE_LOGIN default 10 per 60 s, via envPositiveNumber; targeted 33 tests / 93 assertions; full web 747 / 46 files / 12 152 assertions. No account lockout; per-client keys require trusted proxy. |
| 2026-12-28 | v1.16: failed-login audit (T15) - invalid `POST /api/auth/login` attempts write `auth.login_failed` with normalized email capped at 254 chars, reason `invalid_credentials`, actorId null; org id only when the account exists; no password/token. Existing auth e2e test extended (18/18 local). Web unit suite unchanged 747 / 46 files / 12 152 assertions. |
| 2026-12-29 | v1.17: staff lifecycle management - role change and deactivation (T5/T4 support). Additive `User.disabledAt`; admin routes GET `/api/staff/users`, POST `/api/staff/users/role`, POST `/api/staff/users/status`; session + reset-token revocation; disabled login/session/createSession refusal; self/last-owner guards; owner-only management; Team UI. New `staff-management.test.ts` 8 tests / 80 assertions; auth e2e 18 extended; full web 755 / 47 files / 12 236 assertions. |
| 2026-12-29 | v1.18: active-session management (T5) - `GET /api/account/sessions`, `POST /api/account/sessions/revoke`; own live sessions only, current raw cookie re-verified, current kept/409, `allOthers`, foreign/missing 404, audit without tokens; Account tab Active sessions UI with skeleton loading. New `session-management.test.ts` 4 tests / 34 assertions; auth e2e 18 extended; full web 759 / 48 files / 12 272 assertions. |
| 2026-12-29 | v1.19: organisation name setting (P5-7) - admin-only `GET/POST /api/org/settings`; organisation from principal; update requires an authenticated actor; trims and validates 1-120 chars/no control chars; audit `org.name_updated` old/new name; dev-open read-only; missing org 404; Team tab form. New `org-settings.test.ts` 4 tests / 35 assertions; auth e2e 18 extended; full web 763 / 49 files / 12 308 assertions. |
| 2026-12-29 | v1.20: pharmacist queue escalation flag (P5-2/P5-8) - additive `escalatedAt`, `escalatedById` (`QueueEscalator`) and `escalationReason`; `POST /api/queue/escalate` (`clinical_write`) flags/clears pending items with a 1-1000-char reason, same org/patient scope and anti-oracle 404, resolved 409, invalid 400; attributed audit without free-text reason; `GET /api/queue` returns fields and Review console adds flag/clear; state/assignment/verdict/plan block unchanged. 5 new escalation tests (file 28 / 141 assertions); review-workflow e2e 1/1; WCAG/theme 26/26; full web 768 / 49 files / 12 362 assertions. |
| 2026-12-29 | v1.21: organisation analytics adds count-only `review.escalatedOpen` (pending escalated queue items, org-scoped; resolved retained flags excluded). No new route/capability or patient/staff/reason data; Insights Open reviews subtext updated. `org-analytics.test.ts` 9 / 50 assertions; product 17/17; WCAG/theme 26/26; full web 769 / 49 files / 12 366 assertions. |
| 2026-12-29 | v1.22: web test isolation - `apps/web` test script and `tools/check_claims.py` now use `--isolate=global`; reproduced CI's missing-`DATABASE_URL` cascade locally with the environment unset and verified 769 tests / 49 files / 12 364 assertions with the environment unset. No app/route/API change. |
| 2026-12-29 | v1.23: organisation analytics CSV export (P5-3) - `GET /api/analytics/org/export` (`read`, org scope, day clamp) returns an aggregate `text/csv` attachment with `no-store`/`nosniff`, formula-prefix neutralisation and RFC-4180 quoting; no patient/staff/reason data; Insights link. 3 new tests (file 12/69); product 17/17; WCAG/theme 26/26 (dark multi-panel scan rerun individually); full web 772 / 49 files / 12 383 assertions. |
| 2026-12-29 | v1.24: admin-only reviewer workload (P5-3) - `getReviewerWorkload` + `GET /api/analytics/reviewers?days=N` (`admin`, org scope, days clamp) returns unassigned open and per-clinical-reviewer assigned-open/resolved-in-window counts with disabled flag; no patient identifiers/reasons; Team panel. New 3 tests (file 15/85); auth e2e 18/18 (viewer/caregiver/clinician 403, owner 200); Team e2e + axe; WCAG/theme 26/26; full web 775 / 49 files / 12 401 assertions. |
| 2026-12-29 | v1.25: resolved review records (P5-2) - read-only `GET /api/queue/resolved` (`read`, served-patient scope) joins terminal queue rows to matching resolution transitions; actor/actorId/same-org actorRole/note, no staff email, transition-less rows omitted; Review console Resolved reviews region. 3 new tests (file 31/152); browser 44/44; full web 778 / 49 files / 12 413 assertions. |
| 2026-12-29 | v1.26: per-reviewer turnaround in admin reviewer workload (P5-3) - `getReviewerWorkload` adds `turnaround { samples, medianMs, meanMs, p90Ms }` for matched in-window confirmed/rejected transitions; Team table Median turnaround column; Team e2e seeds temp clinician. 1 new test (file 16/87); Team 1/1; WCAG/theme 26/26 (dark multi-panel rerun); full web 779 / 49 files / 12 415 assertions. |
| 2026-12-29 | v1.27: export self-auditing (P3/P5-3) - `GET /api/audit/export` writes attributed `audit.exported` (limit/actionFilter/count/truncated, no patient data); `GET /api/analytics/org/export` writes `analytics.org_exported` (org/actor/windowDays/format); Team Audit activity adds `Download audit export` link. Audit-query 6/47, org-analytics 16/90; Team e2e 1/1; WCAG/theme 26/26; full web 779 / 49 files / 12 421 assertions. |
| 2026-12-30 | v1.28: reviewer-workload CSV export (P5-3) - admin-only `GET /api/analytics/reviewers/export?days=N`; tidy `section,metric,key,value` CSV with meta and reviewer/turnaround rows, formula neutralisation, no patient data; writes `analytics.reviewer_workload_exported` audit event; Team panel Download reviewer CSV link. 2 new tests (file 18/106); auth e2e 18/18; Team 1/1; WCAG/theme 26/26; full web 781 / 49 files / 12 437 assertions. |
| 2026-12-30 | v1.29: organisation branch registry foundation (P5-1/P5-9) - additive `Branch` model, admin-only `GET/POST/PATCH /api/org/branches`; authenticated writes, org-scoped unique names, duplicate 409, foreign/missing 404, audit create/rename; Team Branches list/create form. 4 new tests (file 8/75); auth e2e 18/18; Team 1/1; WCAG/theme 26/26; full web 785 / 49 files / 12 478 assertions. |
| 2026-12-30 | v1.30: per-organisation audit hash chain (P3-14) - additive `AuditLog.chainId/seq/prevHash/entryHash` and `AuditChainHead`; central `audit()` writer now appends SHA-256 linked rows with bounded conflict retries; admin-only `GET /api/audit/verify` returns structural findings only; event views expose chain metadata for new rows, null for legacy. 8 tests / 86 assertions (`audit-chain.test.ts`); full web 793 / 50 files / 12 564 assertions. No external head anchor, scheduled verification, alerting, or multi-process contention test; append remains best-effort. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | v1.31: P3-15 legacy-prescription tenant claim fixed - NULL-owner rows are never claimable, `/api/plans` returns the same 404 as a missing id and writes no ownership or plan, and same-patient missing-stamp repair remains. Focused ownership/tenancy/api/limits suites 69/69 (209 assertions); full web 810 / 52 files / 12 693 assertions; API 642. P3-16 join-code strength/throttling and P3-17 missing-Origin CSRF hardening remain open. |
| 2026-12-30 | v1.32: P3-16 caregiver join-code hardening - 26-symbol CSPRNG codes (~128.9 bits), bearer-only GET transport (`?code` query refused), a per-code 20/60 s proxy budget with SHA-256 keys, and legacy six-symbol codes retired/hidden. Focused family/API/proxy/status 83/83 (579 assertions); full web 820 / 53 files / 12 760 assertions; API 642. P3-17 missing-Origin CSRF remains open. |
| 2026-12-30 | v1.33: P3-17 CSRF hardening - `cookieMutationAllowed` rejects cross-origin, cross-site/first-party sibling and missing-metadata mutations that carry the session cookie; cookie-less non-browser calls stay allowed; auth E2E fixture supplies an explicit same-origin Origin. Six new proxy tests, proxy/auth-gate 63/63, auth HTTP/browser 18/18, full web 832 / 53 files / 12 838 assertions; API 642. No dedicated CSRF-token path. |
| 2026-12-30 | v1.34: P7-5/P3-5 SQLite restore drill - `tools/backup_sqlite.py drill` performs throwaway backup → verify → restore, compares schema SHA-256, every table row count, order-independent per-row data digests and `PRAGMA foreign_key_check`, refuses report overwrite, logs no row contents and leaves the source untouched. 9 Python tests (healthy open-WAL schema/data and deliberate FK violation); `apps/web/tests/backup-restore.test.ts` 2 tests / 25 assertions on the real Prisma schema with synthetic records and a restored PrismaClient read. Full web 834 / 54 files / 12 864 assertions; API 644. No scheduled/off-host/encrypted backup, backup access control, retention/RPO/RTO or real-data drill. |
| 2026-12-30 | v1.35: API service authentication - the FastAPI tier now requires `Authorization: Bearer <MEDISAATHI_API_KEY>` on every route except `/healthz`, `/readyz` and CORS preflight; bearer is compared in constant time, an unset/short key fails closed (503), and `MEDISAATHI_API_AUTH_DEV_OPEN=1` is the explicit local-test escape. Added 6 tests (`apps/api/tests/test_api_auth.py`): anonymous 401 with `WWW-Authenticate` and security headers, valid key, malformed/wrong key without secret echo, unconfigured/short key, dev-open and preflight. Shared service key only: no per-user API identity/roles, rotation/expiry, mTLS or TLS termination. Full API 652; web unchanged 835 / 54 files / 13 107 assertions. |
