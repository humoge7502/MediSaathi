# Security Architecture and Control-Evidence Matrix

**Document ID:** GP-002
**Version:** 1.0
**Status:** `IMPLEMENTED_AND_TESTED` for the controls listed as verified; **no certification exists**
**Date:** 2026-12-26

> **This is not a compliance statement.** MediSaathi holds no ISO 27001 certificate, no
> SOC 2 report, and no HIPAA or GDPR attestation. This document exists to record, per
> control, what is implemented, what evidence proves it, and what remains — so that a
> future independent assessment has something truthful to audit against.

---

## 1. Why a control-evidence matrix rather than a controls list

A controls list says "we encrypt data". A control-evidence matrix says "encryption at
rest is not implemented, and here is the finding that records it". The second is
useful in diligence, because every gap it names is one the assessor would have found
anyway — and finding them yourself first is the difference between a roadmap
conversation and a credibility failure.

**The rule for this document:** no control may be marked implemented without a named
test or a named mechanism. "We intend to" is recorded as `ABSENT`.

---

## 2. Threat model

### 2.1 Assets

| Asset | Sensitivity | Consequence of compromise |
|---|---|---|
| Patient medication records | **Special category health data** | Privacy breach; possible clinical harm if altered |
| Prescription text | Special category; may contain prescriber and third-party identifiers | Breach |
| Clinician identities and sessions | Personal data | Impersonation; audit corruption |
| Rule corpus | Commercial + patient-safety critical | A poisoned corpus produces wrong findings |
| Audit log | Integrity-critical | Loss destroys defensibility |
| Source code | Commercial | IP loss (MIT-licensed, so low impact by design) |

### 2.2 Adversaries considered

| Adversary | Capability | Primary mitigation | Status |
|---|---|---|---|
| **Unauthenticated network attacker** | Reaches any endpoint | `guard()` default-deny on web; shared bearer service key on the FastAPI tier (health/readiness public) | **Mitigated** |
| **Authenticated cross-tenant user** | Valid session, wrong organisation | Required-`Principal` scoping; tenancy tests | **Mitigated** |
| **Malicious clinician insider** | Legitimate access | Audit log (partial), no read-access logging | **Partial** |
| **Prompt-injection attacker** | Controls document content reaching the copilot | Retrieval restriction, scope refusal, 43-case red-team suite | **Mitigated in test** |
| **Supply-chain attacker** | Compromised dependency | **No dependency scanning** | **Not mitigated** |
| **Insider with database access** | Direct row read | **No encryption at rest** | **Not mitigated** |
| **Physical device thief** | Stolen clinician laptop | Session expiry (8h idle / 30d absolute) | **Partial** |

### 2.3 Explicitly out of scope

Nation-state actors, physical datacentre security (a hosting-provider responsibility),
and social engineering of clinical staff. Recorded so the boundary is visible.

---

## 3. Identity and access

| Control | Status | Mechanism | Evidence |
|---|---|---|---|
| Authentication on patient-data routes | **IMPLEMENTED** | `guard()`/`guardWith(capability)` in `auth-gate.ts`; default-deny unless `MEDISAATHI_AUTH_DEV_OPEN=1`; FastAPI tier adds bearer service authentication (health/readiness public) | all guarded routes; web 835 tests (54 files) + API 652; `tsc --noEmit` exit 0; auth-enforced HTTP e2e 18 |
| Fail-closed on error | **IMPLEMENTED** | Database error during auth returns 401, never anonymous | Code review of `guard()` |
| Password storage | **IMPLEMENTED** | scrypt N=2^15, r=8, p=1; parameters encoded in the hash; timing-safe compare | `password.ts`; password tests |
| Session tokens | **IMPLEMENTED** | 32-byte opaque token; **SHA-256 hash stored**, never the token | `session.ts`; session tests |
| Session expiry | **IMPLEMENTED** | Idle 8h + absolute 30d | Session tests |
| Revocation | **IMPLEMENTED** | On logout, password change, and admin-issued reset (issuance + completion), all devices | Revocation tests + `account-security.test.ts` + auth e2e |
| Login enumeration resistance | **IMPLEMENTED** | Constant-work scrypt on unknown email; identical 401 | `auth/login` route |
| Role vocabulary | **IMPLEMENTED** | 6 roles; `isRole` is the only reader that trusts a stored value | `session.ts` |
| Role enforcement per resource | **IMPLEMENTED (provisional)** | `guardWith(capability)` + `CAPABILITY_ROLES` on all guarded routes | auth-gate decision tests + HTTP e2e; policy sign-off HRD-18 |
| **MFA** | **ABSENT** | — | — |
| **OIDC / SSO** | **ABSENT** | Session-based only | — |
| Password reset / account recovery | **IMPLEMENTED (backend + UI)** | Self-service change-password + admin-issued hashed 30-minute single-use reset tokens; `/login`, `/reset/[token]`, Account tab, Team Password reset section; no email delivery yet | `account-security.test.ts` (10), auth e2e 18, affected main browser suites 43, `docs/PASSWORD_MANAGEMENT.md` |
| User invitation flow | **IMPLEMENTED** | Staff invitations + public accept page; admin Team tab | `staff-invitation.test.ts` (18), auth e2e 16 |
| **API keys / service accounts** | **PARTIAL** | One shared service bearer key for the FastAPI tier (`MEDISAATHI_API_KEY`, ≥32 characters, constant-time; `/healthz` and `/readyz` public); no per-user service accounts | `apps/api/tests/test_api_auth.py` (6) |
| **Privileged-action logging** | **PARTIAL** | Audit log records actor + action; no elevated-privilege distinction | — |

---

## 4. Multi-tenancy

| Control | Status | Mechanism | Evidence |
|---|---|---|---|
| Organisation-scoped records | **IMPLEMENTED** | `Patient.organizationId` required FK | Prisma schema |
| Tenant resolver requires a principal | **IMPLEMENTED** | `scopeFor(principal)` — arity break is the safety property | `session.ts` |
| Fail-closed patient scope | **IMPLEMENTED** | A null patient claims nothing; unclaimed rows are unreachable except via the explicit claim path | `prescriptionInScope`; SEC-003 |
| Cross-tenant isolation tests | **IMPLEMENTED** | Two-organisation fixture; asserts no leakage | `tests/tenancy.test.ts` (405 lines) |
| **Database-level enforcement (RLS)** | **ABSENT** | SQLite has no RLS; application-layer only | — |
| **Facility-scoped access** | **ABSENT** | Org level only; no facility model | — |
| **Tenant-specific retention** | **ABSENT** | No retention policy | — |

**The honest limitation:** isolation is real but is enforced in application code. A
query written without `scopeFor` would not be stopped by the database. The arity
requirement makes that hard to do accidentally and does not make it impossible. RLS is
the correct long-term control and requires the PostgreSQL migration.

---

## 5. Data protection

| Control | Status | Note |
|---|---|---|
| Encryption in transit | **DEPLOYMENT-DEPENDENT** | TLS terminated at the edge; **no HSTS or redirect in the application** (SEC-008) |
| **Encryption at rest** | **ABSENT** | SQLite file unencrypted |
| **Key management / rotation** | **ABSENT** | No secret manager (SEC-010) |
| **Secrets validated at startup** | **ABSENT** | A missing secret fails at first use, not at boot |
| **Backup encryption** | **ABSENT** | No backup policy |
| **Data minimisation** | **PARTIAL** | Endpoints return only what the UI needs; no formal classification or policy |
| **Retention controls** | **ABSENT** | SEC-009 |
| **Deletion workflow** | **ABSENT** | Blocked on UD-05 (erasure vs audit conflict) |
| **Consent records** | **ABSENT** | No consent artefact |
| **Data export** | **ABSENT** | — |
| **Access history** | **PARTIAL** | Write actions audited; reads not logged |
| **Breach response** | **ABSENT** | No process; **and no ability to scope a breach** |
| **Residency configuration** | **ABSENT** | UD-06 |

### 5.1 The control that makes breach response impossible

**Without read-access logging, the company cannot answer "which patients were
affected"** — the first question every regulator and customer asks. This is not a
reporting inconvenience; it means a statutory breach clock could not be met correctly
even with a process in place. It is the highest-priority data-protection gap.

---

## 6. Application security

| Control | Status | Mechanism | Evidence |
|---|---|---|---|
| SQL injection | **MITIGATED** | Prisma parameterised queries throughout; no raw SQL interpolation | Code review |
| XSS | **MITIGATED** | React escaping; no `dangerouslySetInnerHTML` on user content | CSP + code review |
| CSRF | **MITIGATED** | Same-origin check on mutations; SameSite=Lax cookies | `proxy.security.test.ts` |
| CSP | **IMPLEMENTED** | Nonce-based, `strict-dynamic`, no `unsafe-inline` for scripts | `proxy.security.test.ts` (TD-2) |
| Request body limit | **IMPLEMENTED** | Streamed 64 KB cap; 413 before allocation | `limits.test.ts` |
| Rate limiting | **IMPLEMENTED — default per-process; opt-in shared SQLite (same host)** | Sliding window, separate read/write buckets, LRU-bounded in-memory table; `MEDISAATHI_RATE_STORE=sqlite` + HMAC secret shares a budget through Prisma `RateLimitHit` / API SQLite store; cross-host Redis absent | `proxy.security.test.ts` (23), `rate-config.test.ts` (6), `rate-store.test.ts` (5), `test_rate_store.py` (16); standalone HTTP smoke 3×200 then 429 |
| Client key spoofing resistance | **IMPLEMENTED** | XFF honoured only behind `MEDISAATHI_TRUST_PROXY=1`; otherwise shared anon bucket | `proxy.security.test.ts` (MS-02) |
| Request tracing | **IMPLEMENTED** | `x-request-id` minted or validated per request | Contract tests |
| Upload validation | **PARTIAL** | Size and content checks; no malware scanning integration point | SEC-013 |
| SSRF protection | **NOT APPLICABLE** | No user-supplied URL fetching | — |
| **Dependency scanning** | **ABSENT** | SEC-011 | — |
| **Secret scanning in CI** | **ABSENT** | — | — |
| **Container scanning** | **ABSENT** | — | — |
| **SAST / DAST** | **ABSENT** | — | — |
| **SBOM** | **ABSENT** | — | — |

---

## 7. Operational resilience

| Control | Status | Note |
|---|---|---|
| Liveness endpoint | **IMPLEMENTED** | `GET /api/status`, patient-free, no DB read |
| Readiness endpoint | **PARTIAL** | `/api/evidence` doubles as a probe; no DB readiness check |
| Structured logs | **PARTIAL** | Request ID propagated; no centralised aggregation |
| **Centralised observability** | **ABSENT** | Metrics are process-local (SEC-006) |
| **Distributed traces** | **ABSENT** | — |
| **Alerting** | **ABSENT** | — |
| **Backup and restore tested** | **ABSENT** | — |
| **Disaster recovery plan** | **ABSENT** | — |
| Graceful degradation | **IMPLEMENTED** | Model outage falls back to deterministic extraction; engine has no I/O to fail |
| Queue retry / dead-letter | **ABSENT** | No queue infrastructure |
| Migration safety | **PARTIAL** | `prisma db push` in tests; no migration discipline in production (MS-05) |

### 7.1 The one resilience property that is genuinely strong

**The safety plane cannot fail on a dependency, because it has none.** An identity
provider outage, a model provider outage, or a network partition does not stop a
pharmacist screening a prescription. That is a deliberate architectural choice and it
is the resilience claim with the most substance.

---

## 8. Control-evidence summary

| Domain | Implemented | Partial | Absent | Completeness |
|---|---|---|---|---|
| Identity and access | 8 | 2 | 6 | 50% |
| Multi-tenancy | 4 | 0 | 3 | 57% |
| Data protection | 0 | 3 | 11 | 0% |
| Application security | 7 | 1 | 6 | 50% |
| Operational resilience | 2 | 3 | 7 | 17% |
| **Total** | **21** | **9** | **33** | **33%** |

### 8.1 Reading the pattern honestly

The implemented controls are overwhelmingly the ones that live **in the application**
— authentication, tenancy, input handling, CSP. The absent controls are overwhelmingly
the ones that live in **infrastructure and process** — encryption at rest, key
management, backups, observability, scanning, incident response.

That is the typical shape of a codebase built by engineers without an operations
function, and it has a specific procurement consequence: **the platform will pass a
technical code review and fail an infrastructure security questionnaire.**

---

## 9. Path to a defensible security posture

| Phase | Work | Unblocks |
|---|---|---|
| 1 | Encryption at rest + secret manager + key rotation | Real patient data |
| 2 | Read-access logging + audit export + integrity chain | Breach scoping; enterprise requirement |
| 3 | Dependency/secret/container scanning in CI; SBOM | Supply-chain assurance |
| 4 | Centralised observability + alerting | Operating a service |
| 5 | Backup, restore test, DR plan | Business continuity |
| 6 | MFA, SSO/OIDC, role enforcement per resource | Enterprise procurement |
| 7 | External penetration test | Security questionnaire answers |
| 8 | ISO 27001 or SOC 2 | Enterprise certification demand |

**Phases 1 and 2 gate any clinical deployment.** Phases 3–7 gate enterprise sales.
Phase 8 is a commercial choice, not a safety requirement.

---

## 10. What must never be claimed

| Claim | Status |
|---|---|
| "ISO 27001 certified" | No audit performed |
| "SOC 2 Type II" | No report; no observation period |
| "HIPAA compliant" | Partial controls; no BAA, no breach process, no risk analysis |
| "GDPR compliant" | 4 of 32 privacy obligations met |
| "Penetration tested" | No test commissioned |
| "Enterprise-grade security" | 33% of controls implemented, and the gaps are the infrastructure ones |
| "Encrypted at rest" | Not implemented |
