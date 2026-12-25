# MediSaathi — Security Gap Register

**Report ID:** AUDIT-003
**Audit date:** 2026-12-24
**Base commit:** `6a56decda0a43b364cac050a4076baccbc6aed90`
**Scope:** `apps/web` (Next.js 16 fullstack), `apps/api` (FastAPI), Prisma schema, environment handling, transport and storage
**Method:** source reading (M2) plus command execution (M1); every finding traces to a file and line or a command output
**Overall posture:** **NOT SAFE FOR REAL PATIENT DATA.** No route enforces authentication: an anonymous caller is still served as the owning principal, so the verdict this register opens with is unchanged. What has changed is that a principal now *exists* as a value in the code rather than as an absence — `SEC-001` and `SEC-002` carry dated status notes describing exactly what landed and what did not. Read every *Current state* paragraph below as the posture **at the audit date (2026-12-24)**, not as today's.

---

## 0. Threat model used

The application stores and serves: medication regimens, dose-level adherence history, declared pregnancy and paediatric context flags, caregiver relationships, escalation events, and a confirm queue that determines whether a medication was verified.

### Assets

| Asset | Sensitivity | Where it lives |
|---|---|---|
| Prescription text and extracted lines | Special-category health data | `Prescription.rawText`, `extractionJson` |
| Verdicts and safety findings | Special-category health data + safety-critical | `Prescription.verdict`, `findingsJson`, `regimenJson` |
| Adherence history | Special-category health data | `Dose` |
| Pregnancy / child context flags | Special-category health data | `Prescription.contextsJson` |
| Caregiver link + join code | Credential adjacent | `CaregiverLink` |
| Audit log | Integrity-critical | `AuditLog` |
| Safety rules and thresholds | Integrity-critical — modifying these changes clinical output | `data/reference/*.csv`, threshold sets |

### Adversaries considered

| Adversary | Capability assumed |
|---|---|
| A-1 Unauthenticated internet caller | Can reach every route handler |
| A-2 Authenticated low-privilege user (post-Phase 2) | Can reach routes their role allows |
| A-3 Malicious or careless insider | Database or filesystem access |
| A-4 Network attacker | Can observe traffic absent TLS |
| A-5 Supply chain | Can compromise a dependency |
| A-6 Automated scanner | Enumerates routes and payloads |

### Explicitly out of scope

Denial of service at scale, physical access, and side-channel attacks on the deterministic engine. These are recorded as not assessed rather than passed.

---

## 1. Findings

Each finding carries the brief's required fields. Severity uses the register's scale: CRITICAL (exploitable now, health data or safety impact), HIGH (exploitable now, limited blast radius), MEDIUM (requires a precondition or causes integrity drift), LOW (defence-in-depth).

---

### SEC-001 — No authentication of any kind

**Component:** all 15 web route handlers; `apps/web/src/lib/api-helpers.ts`
**Current state (as audited 2026-12-24 — superseded, see "Remediation landed in part" below):** There was no login, no session, no token, no API key, no principal. Every request was served identically to every other. `api-helpers.ts` stated the position explicitly, and `scopePatient()` has since been deleted:

```typescript
/** The identity this build serves. There is no authentication (TD-1), so the
 *  single demo patient — the first Patient row, which every read route already
 *  resolves the same way — is the tenant. */
export async function scopePatient() {
  return await db.patient.findFirst();
}
```

**Evidence (M1/M2):** all 15 handlers under `apps/web/src/app/api/**/route.ts` were enumerated and read. None resolves an identity; none rejects an anonymous request. Route inventory:

```
analytics/route.ts          copilot/route.ts        doses/action/route.ts
evals/route.ts              evidence/route.ts       family/route.ts
formulary/search/route.ts   metrics/route.ts        plans/route.ts
queue/history/route.ts      queue/route.ts          reminders/route.ts
route.ts                    seed/route.ts           verify/route.ts
```

**Severity:** CRITICAL
**User impact:** Any visitor reads any record. There is no notion of "my data".
**Clinical impact:** A safety verdict, its findings and its confirm-queue state are readable and writable by anyone. An attacker can move a queued item to `confirmed`, which is the precise state the architecture exists to require a human for.
**Security impact:** Complete loss of confidentiality and integrity for all stored clinical data. Unlawful processing under DPDP, GDPR Art. 9 and HIPAA.
**Business impact:** Blocks every pilot touching real data; blocks enterprise procurement; blocks any claim of compliance.
**Proposed remediation:** Phase 2. Implement a principal model with:
1. `User` and `Organization` tables; username/email + Argon2id or bcrypt password hash.
2. Server-side session records (opaque random token, hashed at rest, `HttpOnly` `Secure` `SameSite=Lax` cookie, absolute and idle expiry, revocation on logout and on password change).
3. A single `requireSession()` helper that every route handler calls as its first statement, returning 401 before any DB read.
4. A `deny-by-default` middleware so a newly added route is inaccessible until it opts in.
5. Deliberately **not** a hosted identity provider: the deterministic safety plane must remain reachable with no network dependency. An IdP outage must never stop a pharmacist verifying a prescription.
**Dependencies:** SEC-002 (they share the schema change); PostgreSQL migration.
**Acceptance criteria:** An unauthenticated request to each of the 15 routes returns 401 with no body leak. A test enumerates the route directory and fails if any handler lacks `requireSession()`. Session fixation, replay after logout and expiry are all tested.
**Human approval required:** Yes — the session and credential design should be reviewed by a security practitioner before any deployment carrying real data.

**Remediation landed in part (2026-12-25).** The credential substrate exists and is tested; the
enforcement gate that was the point of the finding does **not**, and this section is not closed.

*What is in place.* `User` and `Session` models (`prisma/schema.prisma`); `src/lib/password.ts`
(scrypt, N=2^15 r=8 p=1, parameters encoded in each row as `scrypt$N$r$p$salt$hash` so a future
algorithm change can dispatch per row rather than invalidate every password); `src/lib/session.ts`
(cookie name, `Principal`, `currentPrincipal()`, `requirePrincipal()`, `createSession()`,
`revokeUserSessions()`, `revokeSessionByToken()`, `unauthorized()`). The cookie holds a 32-byte
random token; the table stores only its SHA-256, so a database read cannot mint a working cookie.
Absolute expiry (30 d) and idle expiry (8 h) are both enforced on every lookup, `revokedAt` is
honoured, and a revoked session is never resurrected. `node:crypto` scrypt was chosen over Argon2id
deliberately: this finding's own item 5 forbids a network dependency in front of the safety plane,
and a native module that fails to compile in a container is precisely that outage.

*What is NOT in place, and must be before this finding is closed.* No route returns 401. No login
route issues a cookie. `currentPrincipal()` resolves an anonymous request to the default
organisation, which is today's single-tenant posture made explicit rather than removed. The
enforcement point (`requirePrincipal()`) is written and tested but called by nothing.

*Why the gate was not simply switched on.* Two verified constraints make a first-statement 401 a
regression rather than a fix: `tests/limits.test.ts` pins the 413/400/404 contract of the write
path, which a leading 401 collapses into one status; and Playwright's readiness probe is
`GET /api/evidence` (`playwright.config.ts`), so a 401 there aborts the whole e2e suite before a
browser starts. Closing this finding means shipping a login route and moving the probe, not adding
a guard.

**Status:** `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` — credential substrate landed and tested;
enforcement gate not landed, `HUMAN_APPROVAL_REQUIRED` before it is.

---

### SEC-002 — No authorization and no tenancy

**Component:** Prisma schema; `apps/web/src/lib/api-helpers.ts`
**Current state (as audited 2026-12-24 — superseded, see "Remediation landed" below):** `apps/web/prisma/schema.prisma` (8 123 B at audit time) defined `Patient`, `Prescription`, `ConfirmQueueItem`, `QueueTransition`, `TherapyPlan`, `Medication`, `Dose`, `EscalationEvent`, `CaregiverLink`, `ReminderSetting`, `AuditLog`, `Metric`. A repository-wide search for `organization|tenant|orgId|userId|ownerId|workspaceId|membership` returned **zero** matches in the schema at audit time.

There is no role, no permission, no organisational boundary. The tenancy scope is whichever `Patient` row is first returned by an unordered query.

**Evidence (M1/M2):** schema read in full; keyword search returned no hits.
**Severity:** CRITICAL
**User impact:** Two clinics on one instance see each other's patients. There is no configuration that prevents it.
**Clinical impact:** A clinician could act on another patient's regimen. This is the highest-consequence failure mode in the product.
**Security impact:** No isolation primitive exists — not weak isolation, but none. Row-level security, scoping queries and per-tenant encryption all presuppose a tenant column that does not exist.
**Business impact:** Enterprise SaaS, API licensing and strategic partnership models in the mission are all impossible. A single-tenant on-premises deployment is the only sellable shape today, and even that requires SEC-001.
**Proposed remediation:** Phase 2.
1. Add `Organization`; add `OrganizationMember` with a role enum (`owner`, `admin`, `clinician`, `reviewer`, `caregiver`, `viewer`).
2. Add `organizationId` (non-null, indexed, foreign-keyed) to every clinical entity — `Patient`, `Prescription`, `TherapyPlan`, `Dose`, `EscalationEvent`, `CaregiverLink`, `ReminderSetting`, `AuditLog`.
3. Replace `scopePatient()` with `scopeFor(principal)` returning `{ organizationId, permittedPatientIds }`.
4. Enable PostgreSQL row-level security as defence in depth so an application-layer mistake cannot cross tenants.
5. Migration must be forward-only and reversible, with a documented backfill for any existing rows into a single default organisation.
**Dependencies:** SEC-001; PostgreSQL (SQLite has no RLS).
**Acceptance criteria:** A cross-tenant read returns 404 indistinguishable from a missing row (no existence oracle). A test suite creates two organisations and asserts that no route yields org B's data to org A's session. RLS is verified by connecting as the application role and attempting a cross-org query directly.
**Human approval required:** Yes — the tenancy model is an architecture decision with commercial consequences.

**Remediation landed (2026-12-25).** Tenancy exists at the application layer, and the isolation it
provides is proven by a two-organisation suite. Row-level security does not, and cannot, on this
engine.

*What is in place.* `Organization` model. `Patient.organizationId` — required, indexed,
foreign-keyed, defaulting to the sentinel `org_demo`. `Metric` moved from `@unique(key)` to
`@@unique([organizationId, key])`, so two clinics both incrementing `plans_started` write two rows
rather than fighting over one. `AuditLog.organizationId` and `AuditLog.actorId`, both **nullable**
on purpose: rows written before there was a principal have no owner, and inventing one would be a
false statement in the record this register calls integrity-critical.
`scopePatient()` (`db.patient.findFirst()`) is deleted. `scopeFor(principal)` takes a **required**
principal — the arity break is the safety property, because an optional organisation argument would
let every existing call site keep compiling while silently serving tenant 1. All six former call
sites and all nine remaining unscoped `db.patient.findFirst()` reads were migrated.

*Two of those nine were clinical-correctness defects, not merely authorisation gaps.*
`src/lib/regimen-state.ts` read the active plan with no tenant filter, and its result becomes the
baseline a NEW prescription is screened against — so one clinic's medicines could raise or suppress
a contraindication in another clinic's verdict. `POST /api/copilot` grounded its answers in whichever
active plan came back first, so on a shared instance it answered questions about a stranger's
regimen.

*Anti-oracle defect found by the new suite and fixed.* `POST /api/queue` answered a non-existent
prescription with "Prescription not found" and a foreign one with "No queue row for that field". Both
were 404, but the bodies differed, which told a caller whether a cuid was real — the exact existence
oracle this finding's acceptance criteria forbid. The branches now share one constant.

*Migration is rehearsed, not assumed.* A populated pre-change database was migrated: every row
survived with `organizationId` backfilled, zero orphans, and foreign-key enforcement verified by a
rejected dangling insert (SQLite code 787). `Patient.organizationId` is a real constraint, not
decoration. `scripts/db-push.mjs` mints the default organisation after a successful push, writing
the timestamp as INTEGER epoch milliseconds because that — not the TEXT form the column DDL defaults
to — is what Prisma reads and writes for a SQLite `DateTime` (measured).

*What is NOT done, and is not being claimed.* **PostgreSQL row-level security, item 4 of this
finding's remediation, is not implemented.** SQLite has no row-level security, no roles and no
`SET LOCAL`, so the acceptance criterion "connect as the application role and attempt a cross-org
query directly" cannot be executed on this datastore at all. There is consequently **no defence in
depth**: a future query that bypasses `scopeFor` is stopped by review and by the type system, not by
the database. Item 5's documented backfill is a rehearsal and a script, not a stored migration — this
repository has no `prisma/migrations/` directory and `db push` is its only apply path.

**Status:** `IMPLEMENTED_AND_TESTED` — application-layer isolation, proven by `tests/tenancy.test.ts`
(16 tests: two organisations, every id-taking route refusing cross-tenant reads with a body
indistinguishable from a missing row). RLS remains `EXTERNAL_DEPENDENCY`: PostgreSQL.

---

### SEC-003 — Scope check fails open on a null patient

**Component:** `apps/web/src/lib/api-helpers.ts`
**Current state:**

```typescript
export function prescriptionInScope(
  prescription: { patientId: string | null },
  scopeId: string | null,
): boolean {
  return prescription.patientId === null || prescription.patientId === scopeId;
}
```

A prescription with no `patientId` is treated as in-scope for **every** caller.

**Remediation landed (2026-12-25).** `Prescription.claimedAt` is a nullable
timestamp; "unclaimed" is modelled as `patientId IS NULL AND claimedAt IS NULL`.
`prescriptionInScope` is fail-closed — `scopeId !== null && patientId ===
scopeId && claimedAt !== null` — so a NULL owner and a NULL scope both fall out
of scope. `prescriptionClaimable` is the one predicate that admits an unclaimed
row, and `POST /api/plans` is the one route that calls it: it adopts the row and
stamps both columns inside the plan transaction, guarded by an `updateMany` so a
row already owned by another patient can never be re-owned. `/api/verify` calls
`ensureScopePatient()` before its first write and creates the demo identity on an
empty install, so every verified row is born claimed and the fresh-install
confirm-queue deadlock cannot occur. The queue work list filters on an exact
`patientId` match and answers empty when no patient exists, rather than letting a
NULL scope reach Prisma's `patientId: null`. Tests: `apps/web/tests/ownership.test.ts`
(+7) pins each acceptance criterion below.

**Evidence (M2).** The rationale is documented and defensible in a single-patient build: on a fresh install the first `/api/verify` runs before any `Patient` row exists, so `NULL` means "not claimed yet", and `/api/plans` claims the row when it adopts the prescription. The design is coherent. It is also a fail-open default in a security predicate.

**Severity:** HIGH
**User impact:** Currently invisible, because the database holds one patient. It becomes a cross-tenant read the instant SEC-002 is implemented.
**Clinical impact:** A clinician could act on a prescription that was never claimed by any patient.
**Security impact:** Latent, and precisely the kind of latent default that survives into production because the test suite never exercises two tenants.
**Business impact:** Would be found in any competent security review, at the worst moment.
**Proposed remediation:** Invert to fail-closed. Unowned prescriptions are claimable only through the explicit claim path (`/api/plans`), and every other read requires an exact match. Add a `claimedAt` timestamp so "unclaimed" is a modelled state rather than an absence.
**Dependencies:** None — this can land before SEC-001/002.
**Acceptance criteria:** A test asserting `prescriptionInScope({patientId: null}, anyScope)` returns `false` for every scope except the claim path. Regression test proving the fresh-install verify→plan flow still works.
**Human approval required:** No.
**Status:** `IMPLEMENTED_AND_TESTED` — remediation landed and tested (2026-12-25)

---

### SEC-004 — `.env.development` is tracked and ships a destructive-reset opt-in

**Component:** repository root / `apps/web`
**Current state:** `git ls-files` returns three tracked environment files:

```
.env.example
apps/web/.env.development
apps/web/.env.example
```

`.gitignore` contains `.env` and `.env.local` but **not** `apps/web/.env.development`. The tracked file contains:

```
# Loaded by `next dev` only ... With no
# authentication on the web tier, that route is only unlocked by an explicit
# operator opt-in — here, on a localhost dev server with a throwaway database.
MEDISAATHI_ALLOW_DEMO_RESET=1
```

**Remediation landed (2026-12-25).** `git rm --cached apps/web/.env.development`
untracked the file; it stays on disk for the local demo and is now gitignored.
The root `.gitignore` replaces the two exact-match lines with a rule covering
every variant Next.js loads (`.env`, `.env.local`, `.env.*.local`,
`.env.development`, `.env.production`, `.env.test`) at any depth, with
`!**/.env.example` keeping the templates tracked. `apps/web/.env.example`,
`.env.example` and `docs/DEPLOYMENT.md` no longer tell an operator that
`next dev` supplies the opt-in from a committed file. The new
`apps/web/tests/env-hygiene.test.ts` (8 cases) asserts the index holds only
`.example` env files, asks `git check-ignore --no-index` that every variant is
ignored at all three roots, and checks both shipped templates ship
`MEDISAATHI_ALLOW_DEMO_RESET` and `MEDISAATHI_ADMIN_TOKEN` blank.
`tests/seed-gate.test.ts` continues to own the runtime half: `forceAllowed`
denies when neither variable is set.

**Evidence (M1).** The `forceAllowed()` gate in `apps/web/src/app/api/seed/route.ts` accepts this variable as a complete alternative to the admin token.

**Correcting an overstatement made earlier in this audit:** the seed route is **not** open by default. `forceAllowed()` denies unless (a) `MEDISAATHI_ADMIN_TOKEN` is set and the request carries a length-checked, constant-time-compared `x-admin-token`, or (b) `MEDISAATHI_ALLOW_DEMO_RESET=1`. The route header documents that the previous rule — "`MEDISAATHI_ENV` unset or `development` ⇒ allowed" — failed twice over, and that `docker-compose.yml` passed `MEDISAATHI_ENV` only to the api container, which never reads it. That remediation is real and well reasoned.

**Residual risk, stated accurately:** a tracked file that any clone materialises sets the destructive-reset opt-in to `1`. `next dev` loads it. Any developer who runs the dev server locally has an armed wipe-the-history route. The separate admin-token path is a single static shared secret with no rotation, no scoping, no per-use audit, and no binding to a principal.

**Severity:** HIGH
**User impact:** None for a careful developer; data loss for a careless one.
**Clinical impact:** Destructive to the adherence timeline — the longitudinal history the product's escalation logic depends on.
**Security impact:** Static shared secret; tracked opt-in.
**Business impact:** A tracked `.env` in a health-data repository is a finding in every security questionnaire, and it is trivially avoided.
**Proposed remediation:** Delete `apps/web/.env.development` from tracking, add `apps/web/.env.development` and `apps/web/.env.*.local` to `.gitignore`, and document the opt-in in `apps/web/.env.example` as a value the operator sets themselves. Replace the static admin token with an authenticated principal once SEC-001 lands, so the destructive path is attributable.
**Dependencies:** SEC-001 for full remediation; the untracking is independent.
**Acceptance criteria:** `git ls-files | grep -c '\.env'` returns only the `.example` files. A test asserts the dev server starts with no destructive route armed. A test asserts `forceAllowed` returns `false` when neither variable is set.
**Human approval required:** No.
**Status:** `IMPLEMENTED_AND_TESTED` — gate verified; file untracked and ignore rules pinned by test (2026-12-25)

---

### SEC-005 — Rate limiting is per-process and in-memory

**Component:** `apps/web/src/proxy.ts`
**Current state:**

```
36: * A limiter budget read from the environment. `Number(process.env.X ?? 60)` is
55: const WRITE_LIMIT = envPositiveNumber(process.env.MEDISAATHI_RATE_WRITE, 60);
56: const WRITE_WINDOW_MS = envPositiveNumber(process.env.MEDISAATHI_RATE_WRITE_WINDOW, 60) * 1000;
57: const READ_LIMIT = envPositiveNumber(process.env.MEDISAATHI_RATE_READ, 300);
58: const READ_WINDOW_MS = envPositiveNumber(process.env.MEDISAATHI_RATE_READ_WINDOW, 60) * 1000;
59: const TRUST_PROXY = process.env.MEDISAATHI_TRUST_PROXY === "1";
70: const buckets = new Map<string, Bucket>();
```

The limiter is a `Map` in module scope. Under N workers, an attacker gets N× the configured budget; under a serverless platform, effectively unbounded. `TRUST_PROXY` being opt-in is correct (it prevents `X-Forwarded-For` spoofing), but it must be set correctly behind any real proxy or every request appears to come from one address and shares one bucket.

**Severity:** MEDIUM
**User impact:** None directly.
**Clinical impact:** Low, but an unthrottled `/api/verify` is an unthrottled path to a paid model — cost exposure, and under load a denial of the deterministic tier to legitimate users.
**Security impact:** Brute-force resistance depends entirely on this limiter once SEC-001 lands. A per-process limiter is not a credential-stuffing defence.
**Business impact:** Cost control on the LLM tier.
**Proposed remediation:** Phase 2/6. Move to a shared store (Redis, or PostgreSQL-backed) keyed by principal once SEC-001 exists. Keep the in-memory implementation as a single-process fallback behind the same interface so local development needs no infrastructure. Make `TRUST_PROXY` failure loud: if `MEDISAATHI_TRUST_PROXY` is unset but a proxy header is present at boot, warn.
**Dependencies:** Redis or PostgreSQL; SEC-001 for principal keying.
**Acceptance criteria:** Two workers sharing one store enforce the configured budget exactly. A test proving a spoofed `X-Forwarded-For` cannot escape the limit.
**Human approval required:** No.
**Status:** `IMPLEMENTED_AND_TESTED` (current behaviour) — shared store `DOCUMENTED_ONLY`

---

### SEC-006 — Metrics and verdict counters are process-local

**Component:** `apps/api`; `apps/web/src/app/api/metrics/route.ts`
**Current state:** The web metrics route reads counts from the database (`db.prescription.count()`, `db.therapyPlan.count()`, `db.escalationEvent.count()`, `db.confirmQueueItem.count(...)`) — those are durable and correct. The API tier's verdict aggregation and schema-fail counters are in-memory, a point the repository's own ledger records as `TD-7` and `TD-10` ("`verdict_counts()` and metrics are process-local; multi-worker uvicorn gives per-worker counters").

**Evidence (M1/M2).** Web metrics are DB-backed; API counters are not.
**Severity:** MEDIUM
**User impact:** None.
**Clinical impact:** None.
**Security impact:** Operational blindness — an attack or a safety regression may not be visible. Counters resetting on restart also destroy the evidence trail an incident review needs.
**Business impact:** Usage metering for billing is impossible on in-memory counters. This is a revenue dependency, not just an observability one.
**Proposed remediation:** Phase 6. Persist counters to the shared store or the database behind the same read path. Do this as part of the metering work, since billing and observability need the same primitive.
**Dependencies:** SEC-005's shared store.
**Acceptance criteria:** Counters survive a restart and are identical across N workers.
**Human approval required:** No.
**Status:** `IMPLEMENTED_AND_TESTED` (current behaviour) — shared counters `DOCUMENTED_ONLY`

---

### SEC-007 — Caregiver join code is the only credential and has no issuance story

**Component:** `CaregiverLink`, `apps/web/src/app/api/family/route.ts`
**Current state:** `CaregiverLink` carries a join code. `docs/TECH_DEBT.md` row TD-1 records a 2026-10-27 pass which removed the code from every `GET /api/family` response path, so an anonymous read yields hints only. That fix is real.

What remains: a code that grants access to a patient's medication and adherence data, with no issuance record, no expiry, no rotation, no per-use audit, no rate limit specific to code attempts, and no revocation UI.

**Severity:** MEDIUM (HIGH once real data is present)
**User impact:** A leaked code cannot be revoked by the patient without support intervention.
**Clinical impact:** A third party could observe a regimen and adherence pattern.
**Security impact:** A bearer secret with no lifecycle.
**Business impact:** Any security questionnaire will ask how caregiver access is granted, revoked and audited.
**Proposed remediation:** Phase 2. Issue codes from an authenticated principal, record issuance (who, when, to whom), expire them, rate-limit attempts, allow revocation, and emit an audit event on every use. Bind the code to a `CaregiverLink` row with an explicit state machine rather than treating possession as sufficient.
**Dependencies:** SEC-001, SEC-002.
**Acceptance criteria:** Expired, revoked and unknown codes all fail identically. Every successful use produces an audit row naming the link and the principal.
**Human approval required:** Yes — caregiver consent is a DPDP and GDPR question, not only an engineering one.

---

### SEC-008 — No transport security enforcement

**Component:** deployment (repository level)
**Current state:** The repository contains no HSTS configuration, no TLS termination configuration, and no redirect from HTTP. `docs/DEPLOYMENT.md` was not verified to require TLS. Cookie flags cannot be assessed because there are no cookies (`SEC-001`).

**Severity:** MEDIUM
**Clinical impact:** Medication data observed in transit.
**Security impact:** Bearer-secret and session interception.
**Business impact:** A hard blocker in enterprise procurement.
**Proposed remediation:** Phase 6. Terminate TLS at the edge; set `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`; redirect all HTTP; mark all cookies `Secure`. Add a CI check that the production configuration refuses to start without TLS termination declared.
**Dependencies:** SEC-001 (cookies).
**Acceptance criteria:** An HTTP request is redirected; an HSTS header with the stated max-age is present on every response; a boot check fails closed when TLS is not declared in production mode.
**Human approval required:** No.

---

### SEC-009 — Audit log is in-database only, with no export, integrity or retention control

**Component:** `AuditLog`, `apps/web/src/lib/api-helpers.ts` (`audit()`)
**Current state:** `audit()` writes rows. There is no append-only guarantee (an operator with database access can edit or delete them), no hash chaining, no export sink, no retention policy, and no alerting on the security-relevant event types. The audit row records an event and a JSON payload; it does **not** record a principal, because `SEC-001` means there is none.

**Severity:** HIGH (for any regulated or enterprise deployment)
**Clinical impact:** An incident review cannot establish who confirmed a queued safety finding.
**Security impact:** An attacker with database access erases the evidence of their access.
**Business impact:** SOC 2, ISO 27001 and every hospital security review require a tamper-evident, exportable audit trail with defined retention.
**Proposed remediation:** Phase 2/6. Add `actorId`, `actorRole`, `organizationId`, `requestId`, `ip` (with a documented privacy position) to every audit row. Hash-chain rows so deletion or edit is detectable. Stream to an append-only sink. Define and enforce a retention period. Alert on authentication failure, privilege change and destructive actions.
**Dependencies:** SEC-001, SEC-002.
**Acceptance criteria:** A tampered row is detectable by verification. An export produces a complete, ordered trail for a given patient. Retention deletion is itself audited.
**Human approval required:** Yes — retention period is a legal determination per jurisdiction.

---

### SEC-010 — No secret management, rotation or startup validation

**Component:** configuration
**Current state:** Secrets are read from `process.env` with defaults. `MEDISAATHI_ADMIN_TOKEN` absent means the token path is closed (fail-safe, good). But there is no startup validation listing required secrets, no rotation procedure, no secret store integration, and no detection of a secret committed to the repository. The repository has no secret-scanning gate in CI.

**Evidence (M2).** No `.gitleaks.toml`, no `detect-secrets` baseline, no secret-scan step in the CI configuration read.
**Severity:** HIGH
**Security impact:** A leaked secret is discovered by an outsider.
**Business impact:** Secret scanning is a baseline expectation in enterprise diligence.
**Proposed remediation:** Phase 6. Add a secret-scanning gate to CI (gitleaks or equivalent) that fails the build. Validate required secrets at startup and refuse to boot when a production-mode deployment is missing any. Document a rotation runbook. Never log secret values — add a logging filter that redacts known secret names.
**Dependencies:** None.
**Acceptance criteria:** A commit containing a plausible secret fails CI. Booting in production mode without a required secret fails with a single actionable message.
**Human approval required:** No.

---

### SEC-011 — Dependency vulnerability scanning absent

**Component:** supply chain
**Current state:** `constraints.txt` pins API dependencies (`fastapi==0.162.0`, `starlette==1.10.0`, `pydantic==2.14.2`, `pytest==9.2.0`, `hypothesis==6.170.13`, `ruff==0.17.3`, `httpx==0.28.1`, `httpx2==2.16.0`). The web tier uses `bun` with a lockfile. No `pip-audit`, `bun audit`, Dependabot or equivalent gate was found in CI.

**Severity:** MEDIUM
**Security impact:** A known CVE in a pinned dependency ships silently. Pinning is good for reproducibility and bad for patching unless something watches it.
**Business impact:** Procurement asks for a vulnerability-management policy.
**Proposed remediation:** Phase 6. Add `pip-audit` and `bun audit` to CI on a schedule as well as on change; fail on high/critical. Configure automated dependency update PRs. Document the response SLA per severity.
**Acceptance criteria:** A CI job fails on a high-severity advisory in a pinned dependency.
**Human approval required:** No.

---

### SEC-012 — Prompt-injection surface on the perception and copilot layers

**Component:** `apps/web/src/lib/ai/*`, `apps/api/app/vision.*`, `apps/web/src/app/api/copilot/route.ts`
**Current state:** Free-text prescription input and copilot queries are passed to a model. The architecture already contains the correct structural defence: the model's output is *proposals* screened by a deterministic plane, and low-confidence or unresolvable output is refused or queued. It also fails closed on extraction error — the code path returns `engine: "deterministic-fallback"` with the note `"Extraction crashed — refusing rather than guessing."`

That is the right design and it materially limits injection impact: an injected instruction cannot make the plane skip a check, because the plane does not consult the model for decisions.

**Residual exposure:** the copilot's own retrieval-augmented answer is model-authored prose. An injected document in the retrieval set could produce misleading text. The repository has refusal and `service_unavailable` states (`RES-12`), and an out-of-knowledge probe (`RES-13`), which is good practice.

**Severity:** MEDIUM
**Clinical impact:** A user could be shown incorrect explanatory text. Mitigated by the plane's independent verdict, not by the copilot's correctness.
**Security impact:** Data exfiltration through model output is possible if any retrieved content is attacker-controlled.
**Proposed remediation:** Phase 5. (1) Keep the copilot strictly read-only and structurally incapable of emitting a verdict — assert this in a test that greps the copilot module for imports of the decision path. (2) Delimit untrusted content explicitly and never concatenate it into the instruction region. (3) Record in every copilot response which sources were retrieved. (4) Add an evaluation set of adversarial documents with an expected-refusal assertion.
**Dependencies:** None.
**Acceptance criteria:** An adversarial document in the retrieval corpus cannot cause a copilot answer that contradicts the plane's verdict, proven by an automated adversarial eval.
**Human approval required:** No for the technical control; yes before any copilot output is presented as clinical guidance.

---

### SEC-013 — Uploaded prescription images: size and content validation

**Component:** `apps/api` upload path
**Current state:** `docs/TECH_DEBT.md` row RES-5 records remediation of upload handling: an allow-list of MIME types, bounded read, signature/MIME agreement, and recognised HEIF brands, with regressions in `test_redteam.py`. The web `/api/verify` route takes JSON text with explicit bounds (`text.length > 4000` rejected) and caps contexts at 20, with a deliberate documented decision not to truncate individual context strings (truncating could drop the word that raises a contraindication). Both decisions are correct and well reasoned.

**Evidence (M2).** The web route reads JSON only — no multipart, no file handling. Upload handling lives in the API tier with the RES-5 controls.
**Severity:** LOW (API tier) / NOT_APPLICABLE (web tier, JSON only)
**Proposed remediation:** Verify the RES-5 controls still hold when storage moves off local disk in Phase 2/6; add a decompression-bomb and an image-parser fuzz case.
**Status:** `IMPLEMENTED_AND_TESTED` (per repository tests) — `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` by this audit, since the red-team suite was not run this session.

---

## 2. Attack-path summary

Ranked by what an attacker gains per unit of effort, assuming no authentication has been added.

| Rank | Path | Gain | Blocked by |
|---|---|---|---|
| 1 | `GET /api/plans`, `/api/queue`, `/api/family`, `/api/analytics` unauthenticated | Entire clinical record, including caregiver links | SEC-001 |
| 2 | `POST /api/queue` to move a pending item to `confirmed` | Integrity of the safety decision — the one thing the architecture exists to protect | SEC-001 + reviewer attribution (CLINICAL) |
| 3 | `POST /api/seed {force:true}` where `MEDISAATHI_ALLOW_DEMO_RESET=1` | Destruction of the adherence timeline | SEC-004 |
| 4 | `POST /api/verify` unthrottled | Cost exhaustion on the model tier | SEC-005 |
| 5 | Read `/api/metrics`, `/api/evals` | Inference about the population served | SEC-001 |

The second row is the one to keep in view. The product's entire thesis is that a *human* confirms ambiguous medication identity. Today, anyone can confirm anything, and the audit trail has no field in which the human's identity would go. Closing SEC-001 and adding reviewer attribution are a single architectural act, and they are what turn the architecture law's third clause from a promise into a property.

---

## 3. Controls that are present and correct

Recording these so remediation does not regress them.

| Control | Where | Assessment |
|---|---|---|
| Destructive reset denies by default | `seed/route.ts` `forceAllowed()` | Constant-time compare, empty token never unlocks, previous default-allow bug documented and fixed |
| Foreign row id returns indistinguishable 404 | multiple routes | No existence oracle — good |
| Join code never returned by read routes | `family/route.ts` | Verified by repository tests |
| Body size bounded while streaming | proxy | Prevents memory exhaustion |
| `/api/evals` single-flight | evals route | Prevents concurrent expensive evaluation |
| CSP nonce, no `unsafe-inline` for scripts | `src/proxy.ts`, `layout.tsx` | Per-request nonce, `strict-dynamic`; styles keep `unsafe-inline` deliberately (no untrusted HTML rendered) |
| Extraction fails closed | `verify/route.ts` | `"Extraction crashed — refusing rather than guessing."` |
| Upload MIME allow-list + signature agreement | `apps/api` | Per RES-5 |
| Rate limiter present and configurable | `src/proxy.ts` | Correct shape; only the backing store is wrong |
| `TRUST_PROXY` opt-in | `src/proxy.ts` | Prevents `X-Forwarded-For` spoofing |

---

## 4. Not assessed

Stated so that silence is not read as a pass.

- No penetration test, internal or external.
- No SAST or DAST run.
- No dependency vulnerability scan executed.
- No infrastructure or cloud configuration reviewed (none exists in the repository beyond a compose file).
- No review of the API tier's middleware beyond reading `middleware_security.py`'s existence in the debt ledger.
- No cryptographic review of any implementation.
- No privacy impact assessment performed; DPDP/HIPAA/GDPR applicability is `HUMAN_APPROVAL_REQUIRED`.

---

## 5. Remediation sequence

| Order | Finding | Effort | Unblocks |
|---|---|---|---|
| 1 | SEC-003 fail-closed scope | **Done 2026-12-25** | Nothing, but removes a latent cross-tenant read before it becomes one |
| 2 | SEC-004 untrack `.env.development` | **Done 2026-12-25** | A clean security questionnaire answer |
| 3 | SEC-001 authentication | L | Every enterprise conversation |
| 4 | SEC-002 tenancy + roles | L | SaaS, API licensing, partnerships |
| 5 | SEC-009 audit attribution + chain | M | SOC 2, hospital review |
| 6 | SEC-007 caregiver code lifecycle | M | Caregiver flows with real data |
| 7 | SEC-005, SEC-006 shared store | M | Multi-worker deployment, metering |
| 8 | SEC-010, SEC-011 CI gates | S | Diligence baseline |
| 9 | SEC-008 TLS enforcement | S | Deployment |
| 10 | SEC-012 copilot hardening | M | Public copilot exposure |

Items 1–2 are small and can land immediately. Items 3–4 are the same schema migration and should land together.

---

**Prepared by:** automated security audit
**Reviewed by:** none — `HUMAN_APPROVAL_REQUIRED`
**Status of the platform:** `BLOCKED` for real patient data until SEC-001 and SEC-002 are closed and tested.
