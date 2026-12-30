# THREAT_MODEL.md — what an attacker is trying to do to MediSaathi

**Document ID:** SEC-TM-001
**Version:** 1.0
**Date:** 2026-12-27
**Status:** engineering working note, not a security certification
**Long-form:** `docs/global-platform/SECURITY_ARCHITECTURE.md` §2 (assets, adversaries)

> A threat model is a list of things that can go wrong with an owner attached to
> each. This one is written from the code as it stands, with a control only where
> a control exists in the code.

---

## 1. Assets

| Asset | Why it matters | Where it lives |
|---|---|---|
| Patient medication records, contexts, age/sex | PHI-shaped personal data; identity + condition | `apps/web` Prisma SQLite |
| Verified prescriptions, verdicts, plans, dose logs, escalations | clinical record; wrong values cause harm | same |
| Caregiver join codes / links | grant access to a patient's care circle | `/api/family` |
| Session cookies and password hashes | account takeover | cookie + `Session`/`User` tables |
| Deterministic rule tables (`data/`) | safety decisions; integrity is clinical | CSV → generated TS / API load |
| Model provider key | cost/abuse | server env only |
| Evaluation fixtures / run manifests | evidence integrity | `eval/` |

## 2. Adversaries and threats

| # | Threat | Control today | Residual / open |
|---|---|---|---|
| T1 | **Unauthenticated access** to patient data | `guard()` on every patient-data route; fail-closed; allowlist exact-match | Tests added for route coverage (`tests/auth-gate.test.ts`); live 401 over HTTP is e2e-level only |
| T2 | **Cross-patient** access (IDOR) | id-taking routes check the row's patient is in scope; foreign id answers the same 404 as missing; NULL-owner legacy prescriptions are never claimable by any scope (2026-12-30, P3-15) | SQLite lacks RLS; review-dependent; same-patient claim-stamp repair remains allowed |
| T3 | **Cross-organisation** access | every patient query via `scopeFor(principal)` filtered by `organizationId`; active-patient cookie is re-verified against that org | multi-patient selection exists for owner/admin/clinician/reviewer; no per-patient staff assignment yet |
| T4 | **Privilege escalation via roles** | role vocabulary validated; unknown → viewer; **`guardWith(capability)` enforces a least-privilege table on every guarded route** (2026-12-27) | policy is a provisional engineering default pending professional-responsibility sign-off (**HRD-18**); no per-object ACLs or segregation of duties |
| T5 | **Stolen/expired/revoked session** replay | token hash stored; revoked/expired/idle rejected; logout, password change and admin-issued reset revoke all sessions; reset tokens are hashed, 30-minute, single-use; staff role changes and deactivation revoke target sessions; deactivation also revokes pending reset tokens, blocks login and is refused by session lookup and session creation; a signed-in user can list their active sessions and revoke another/all-other sessions (current session kept; raw cookie re-verified) | no MFA/SSO; no device/browser labels or IP display; no new-session notification |
| T6 | **Credential stuffing / account enumeration** | login constant-work scrypt (dummy hash for unknown emails), same 401 for wrong password and unknown email; proxy gives `POST /api/auth/login` its own bucket and budget (`MEDISAATHI_RATE_LOGIN`, default 10 per 60 s, 2026-12-28) separate from generic write/read buckets | no account lockout or adaptive challenge; counts all login POSTs (success or failure), per-client keys require `MEDISAATHI_TRUST_PROXY=1`, and the shared limiter is same-host only |
| T7 | **CSRF / cross-origin mutation** | proxy rejects mismatched `Origin` and cookie-authenticated mutations with no browser metadata; `Origin` must match `Host`, or `Sec-Fetch-Site` must be `same-origin`/`none`; sibling `same-site` refused (P3-17) | no separate CSRF-token endpoint; a non-browser client using the session cookie must send `Origin`; cookie `SameSite=Lax`, `HttpOnly` remain defense in depth |
| T8 | **Injection** (SQL / XSS / prompt) | parameterised Prisma; React escaping; `strict-dynamic` nonce CSP; copilot has prompt-injection containment and refuses scopes | no independent audit of every prompt path this pass |
| T9 | **Malicious / oversized upload** | upload type allowlist + signature/MIME agreement + bounded body (1 MiB JSON, 12 MiB multipart) on API tier | OCR malware scanning absent (SEC-004 in old register) |
| T10 | **LLM makes a safety decision / hallucinates** | two-plane law: the model extracts/explicates, the deterministic engine decides; copilot has gates and refusal scopes | — (structural) |
| T11 | **Out-of-population patient screened as adult** | H-09 population gate refuses before any finding in both tiers; web verify/plan re-screening now applies stored patient contexts and age-derived paediatric bands, including legacy pass records (2026-12-30) | boundary is engineer-default, unapproved (HRD-10); missing/undeclared age and context remain ungated; broad input-completeness gaps remain open |
| T12 | **Silent absence of a rule** ("no interaction found" for an uncovered pair) | coverage figures recorded (83 of 583 molecules addressed by no rule) | no corpus-coverage disclosure (H-02 / HRD-11) |
| T13 | **Rule/data tampering** | manifest hashes (LF-normalised) checked by `make data-check`; generated tables hash-pinned | repo write access = trust root |
| T14 | **Abuse of the eval run endpoint** | `POST /api/evals` is an authenticated `admin` capability and refuses before reading the body; single-flight + reuse window (`run-guard.ts`) still bounds cost; `GET` remains public (labelled case list only, no model) | resolved 2026-12-28 for anonymous abuse; a compromised admin session or a deployment with `MEDISAATHI_AUTH_DEV_OPEN=1` remains a risk, as for any admin action |
| T15 | **Secret leakage in logs** | request logging is metadata; credentials/tokens not logged; failed sign-ins write `auth.login_failed` audit rows with normalized email capped at 254 chars + reason, actorId null, organizationId only when the account exists, and never the password/token (2026-12-28); admin-only org-scoped audit read/export and AI-failure read APIs (2026-12-28); new audit rows are hash-chained per organisation (2026-12-30) | no central log review, dashboard or alerting; failed-login rows for unknown emails have null organisation and are not exposed through the org-scoped audit read; chain scope and limits are T21 |
| T16 | **Dependency / supply chain** | pinned constraints, `pip-audit`, `bun audit`, gitleaks secret scan, container checks in CI | — |
| T17 | **Data exfiltration via export** | FHIR/export paths gated by consent/verification (tests `test_export_consent.py`, `test_fhir_export_refuses_unverified_reads`) | not re-audited this pass |
| T18 | **Operator misconfiguration opens the surface** | default is enforce; `MEDISAATHI_AUTH_DEV_OPEN=1` only opt-out and documented as never for deployment | if set in production, anonymous owner principal is served — must be treated as an incident |
| T19 | **Session fixation / token prediction** | 32 random bytes, server-minted, hashed at rest | — |
| T20 | **Availability / multi-worker binding** | Both rate limiters now have an optional same-host SQLite shared store (API 2026-12-27; web Prisma `RateLimitHit` 2026-12-28), with HMAC keys and memory fallback | default remains per-process memory; schema-fail/API counters remain per-process; **no cross-host store (Redis)** |
| T21 | **Audit-log tampering, insertion or truncation** | Per-organisation SHA-256 chain plus a committed head; admin-only `GET /api/audit/verify`; tamper, middle-deletion, tail-truncation, unsigned-insertion and concurrent-append tests (2026-12-30; `docs/AUDIT_INTEGRITY.md`) | Chain and head share the SQLite database: a full database admin can rewrite both. No external head anchor, scheduled verification, alerting, or immutable off-host copy; append remains best-effort under database failure |
| T22 | **Caregiver bearer join-code guessing or leakage** | 26-symbol CSPRNG codes (128.9 bits) with fixed-width hints; per-code 20/60 s sliding bucket keyed by SHA-256 on top of the per-client read budget; `Authorization: Bearer` only, `?code=` refused; legacy six-symbol codes hidden/rejected (2026-12-30, P3-16) | No hard lockout; legacy short links require reissue; rate store is memory/same-host SQLite only; the code is stored plaintext at rest |
| T23 | **Unauthenticated access to the FastAPI verification tier** | Every route except `/healthz`, `/readyz` and CORS preflight requires `Authorization: Bearer <MEDISAATHI_API_KEY>` (>=32 characters, constant-time comparison); unset/short fails closed 503; compose still binds loopback; `apps/api/tests/test_api_auth.py` (6 tests) covers anonymous 401, valid key, malformed/wrong key, unconfigured/short key, explicit dev-open and preflight | One shared service key: no per-user API identity/authorisation, key rotation/expiry, mTLS or TLS termination; operators must set the key and keep `MEDISAATHI_API_AUTH_DEV_OPEN` unset outside tests |

## 3. Out of scope for this model

Enterprise SSO/MFA, ABDM/DEPA integration, formal ISO 27001 / HIPAA / DPDP
certification, network perimeter, physical access, and workforce security.
Nothing here is an audit result.

## 4. Highest-priority open items (engineering)

1. **Role-policy approval** (T4) — enforcement is implemented; the capability
   table itself needs professional-responsibility sign-off (**HRD-18**).
2. **Shared rate limiting / counters** (T20, SEC-005) — both tiers have an
   opt-in shared SQLite store (same host, 2026-12-28); no cross-host store;
   counters remain per-process.
3. **Encryption at rest / key management** — absent.
4. **Backup and restore** — an automated local synthetic drill (schema,
   row/data digests, foreign keys, real Prisma schema) exists; scheduling,
   off-host/encrypted copy, backup access control, retention/RPO/RTO and a
   real-data drill remain absent.
5. **Security monitoring / centralised logs** — absent; per-organisation
   audit hash chains exist (T21) but have no scheduled verification, alerting,
   or external head anchor.
6. **H-09 boundary approval** — clinical decision (HRD-10).
