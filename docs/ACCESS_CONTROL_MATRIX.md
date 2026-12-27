# ACCESS_CONTROL_MATRIX.md — who can reach what, as implemented

**Document ID:** SEC-ACL-001
**Version:** 1.0
**Date:** 2026-12-27
**Scope:** `apps/web` (the product tier). The FastAPI tier has no end-user auth of
its own and is a service component behind the product app.
**Long-form context:** `docs/global-platform/SECURITY_ARCHITECTURE.md`

> **Read this first.** Every row below was read from the code on 2026-12-27.
> "Guard" means `guard()` in `src/lib/auth-gate.ts` ran and its `Response`
> branch was honoured. This matrix is a description, not a certification.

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
| `/api/doses/action` | POST | ✅ | patient data |
| `/api/family` | GET, POST | ✅ | patient data |
| `/api/reminders` | GET, POST | ✅ | patient data |
| `/api/analytics` | GET | ✅ | patient data |
| `/api/copilot` | GET, POST | ✅ | patient data in context |
| `/api/metrics` | GET | ✅ | counts; now behind auth |
| `/api/seed` | POST | ✅ | demo reset, additionally flag-gated |
| `/api/evidence` | GET | ❌ | **public allowlist** — engine self-test + published numbers, e2e readiness probe |
| `/api/formulary/search` | GET | ❌ | **public allowlist** — published catalogue, no patient |
| `/api/status` | GET | ❌ | **public allowlist** — liveness, patient-free |
| `/api/auth/login`, `/api/auth/logout` | POST | ❌ | auth prefix — by definition |
| `/api/evals` | GET, POST | ❌ | **unauthenticated by design** — not patient data; single-flight + reuse guard exists because of this |
| `/api` | GET | ❌ | liveness message; no data, no model |

**What the gate refuses:** no cookie, a forged cookie, a revoked session, an
expired session, a session past its idle window, and any database error during
lookup (fail-closed). The proxy (`src/proxy.ts`) adds rate limits and a
cross-origin mutation check (403) but is **not** the authentication authority.

A static coverage test — `apps/web/tests/auth-gate.test.ts` — fails if a new
`route.ts` under `src/app/api` neither calls `guard()` nor is on the explicit
public/exception list, or if an allowlist entry names a route that no longer
exists (a stale grant). 10 tests.

## 3. Authorisation — the part that is NOT implemented

**Roles exist and are recorded, but no route checks them.** A user with role
`viewer` can call every route a `clinician` or `owner` can. This is the known
gap stated in `docs/global-platform/SECURITY_ARCHITECTURE.md` ("Role enforcement
per resource — ABSENT"). The fix is a policy decision (which role may do what)
as well as code, and is tracked in `docs/MASTER_EXECUTION_TRACKER.md` (P3).

| Capability | Any authenticated user today? |
|---|---|
| Read patient scope | yes |
| Run verify / build plan | yes |
| Resolve a queue item | yes |
| Log a dose action | yes |
| Add a caregiver | yes |
| Reset demo data | yes (also `MEDISAATHI_ALLOW_DEMO_RESET`) |
| Run the eval suite | unauthenticated (see above) |

**Not claimed:** least-privilege enforcement, RBAC, MFA/SSO.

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

## 6. Unauthenticated-by-design — the risk, stated

`POST /api/evals` runs the copilot eval suite (model calls, up to 300 s) with no
session. It is not patient data and the route is single-flight with a reuse
window, but it is a cost/abuse surface and is the reason `run-guard.ts` exists.
Treating it as admin-only is an open decision.

## 7. Change log

| Date | Change |
|---|---|
| 2026-12-27 | Initial matrix. Verified by reading routes; added `tests/auth-gate.test.ts` route-coverage gate. Role enforcement confirmed absent. |
