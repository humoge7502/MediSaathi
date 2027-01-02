# Implementation Status

**Report ID:** OPS-004
**Date:** 2026-12-26
**Branch:** `claude/medisaathi-global-platform`
**Baseline commit:** `e8ff206`
**Status:** `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` for the platform overall; **not production-ready for clinical use**

> **The one-line answer.** A working, tested, deterministic medication-safety platform
> with authentication and tenant isolation enforced, two open patient-safety gaps, one
> legal blocker that prevents any commercial sale, and no regulatory classification. The
> documentation is complete; the company does not exist.

---

## 1. What was actually built this session

### 1.1 Code — one substantive change

| ID | Change | Status |
|---|---|---|
| **SEC-001** | Authentication enforced on every patient-data route | `IMPLEMENTED_AND_TESTED` |

Details:

| Item | Location | Note |
|---|---|---|
| Fail-closed auth gate | `apps/web/src/lib/auth-gate.ts` | Default-deny; enables only via `MEDISAATHI_AUTH_DEV_OPEN=1` |
| Login with enumeration resistance | `apps/web/src/app/api/auth/login/route.ts` | Constant-work scrypt on unknown email |
| Logout with revocation | `apps/web/src/app/api/auth/logout/route.ts` | Row revoked before cookie cleared |
| Patient-free liveness | `apps/web/src/app/api/status/route.ts` | No DB read, no patient data |
| Routes guarded | 11 patient-data routes | `analytics`, `copilot`, `doses/action`, `family`, `metrics`, `plans`, `queue`, `queue/history`, `reminders`, `seed`, `verify` |
| Latent defect fixed | 4 test files | Missing `fixtures.ts` imports for `servedPatient()` / `createPatient()` |

**Verified:** 518 API + 550 web tests pass; `tsc --noEmit` exits 0.

**Deliberate exception:** `/api/family` GET keeps the caregiver join-code path
unauthenticated — the code *is* the capability. The no-code patient view is gated.

### 1.2 Documentation — 67 deliverables

| Directory | Files | Character |
|---|---|---|
| `docs/clinical/` | 10 | Governance, risk file, four specifications, validation plan, evidence register, incident mgmt, provenance policy |
| `docs/regulatory/` | 7 | Five jurisdiction assessments, privacy matrix, QMS plan |
| `docs/global-platform/` | 8 | Blueprint, product strategy, expansion, architecture (technical/security/privacy), roadmap, interoperability |
| `docs/business/` | 9 | Model, personas, discovery, sales, pilots, pricing, partnerships, international GTM, competition |
| `docs/fundraising/` | 9 | Pitch, summary, use of funds, financial model, cap table, founder wealth, targeting, data room, DD FAQ |
| `docs/company/` | 6 | Incorporation, founder agreement, IP, governance charter, hiring, board |
| `docs/data/` + `docs/integrations/` | 2 | Licence register, catalogue adapters |
| `reports/global-platform/` | 10 | Audit, inventory, architecture assessment, five registers, research log, decisions, human actions, this report, tests, handover |

---

## 2. Release classification, per capability

| Capability | Classification | Blocking issue |
|---|---|---|
| Deterministic safety engine | `IMPLEMENTED_AND_TESTED` | Rules are not clinically signed |
| Medication identity | `IMPLEMENTED_AND_TESTED` | `country` not required |
| Reconciliation (9 classes) | `IMPLEMENTED_AND_TESTED` | No review-priority model |
| Confirm queue + human review | `IMPLEMENTED_AND_TESTED` | — |
| Authentication | `IMPLEMENTED_AND_TESTED` | No MFA, no SSO |
| Tenant isolation (application layer) | `IMPLEMENTED_AND_TESTED` | No DB-level RLS |
| Audit log | `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` | No export, no integrity chain, no read logging |
| Grounded copilot | `IMPLEMENTED_AND_TESTED` | Emergency wording unapproved |
| FHIR export | `IMPLEMENTED_AND_TESTED` | Export only; no ingest |
| **Population gate (H-09)** | **`BLOCKED`** | Clinical decision on boundary |
| **Corpus coverage disclosure (H-02)** | **`BLOCKED`** | Clinical approval of wording |
| Rule registry | **Absent** | — |
| Encryption at rest | **Absent** | — |
| Shared rate limiting | **Absent** | SEC-005 |
| ABDM integration | **`EXTERNAL_DEPENDENCY`** | No registration or authorisation |
| Clinical validation (studies A–D) | **`EXTERNAL_DEPENDENCY`** | Ethics, annotators, licensed data |
| Regulatory classification | **`HUMAN_APPROVAL_REQUIRED`** | UD-03 |
| Corpus commercial licence | **`BLOCKED`** | UD-01 |
| Company incorporation | **`HUMAN_APPROVAL_REQUIRED`** | UD-02 |

---

## 3. Security findings

| ID | Finding | Status |
|---|---|---|
| SEC-001 | No authentication | **CLOSED** this session |
| SEC-002 | No authorization / tenancy | Closed (earlier) |
| SEC-003 | Scope check fails open | Closed (earlier) |
| SEC-004 | Tracked destructive-reset opt-in | Closed (earlier) |
| SEC-005 | Per-process rate limiting | **OPEN** |
| SEC-006 | Process-local metrics | **OPEN** |
| SEC-007 | Join code has no issuance story | Open |
| SEC-008 | No transport security enforcement | **OPEN** |
| SEC-009 | Audit log: no export/integrity/retention | **OPEN** |
| SEC-010 | No secret management | **OPEN** |
| SEC-011 | No dependency vulnerability scanning | **OPEN** |
| SEC-012 | Prompt-injection surface | Open — 43-case suite mitigates |
| SEC-013 | Upload size/content validation | **OPEN** |

**Closed: 4 of 13. Open: 9.**

### 3.1 The security position in one sentence

Application-layer controls are implemented and tested; infrastructure controls
(encryption at rest, key management, backups, observability, scanning) are absent. The
platform would **pass a code review and fail an infrastructure security questionnaire**.

---

## 4. Clinical safety position

| Hazard | Severity | Status |
|---|---|---|
| **H-09** Paediatric/renal patient screened against adult caps | **Critical** | **OPEN — no control, no test** |
| **H-02** Out-of-corpus pair silently unexamined | High | **OPEN — no disclosure** |
| H-07 Unauthenticated access | Catastrophic | **CLOSED** this session (largest risk reduction achieved) |
| H-05 Silent suppression of a finding | Critical | Controlled by design |
| H-10 Alert fatigue | Moderate | Unmeasured |
| H-01…H-10 | Various | 8 of 10 have controls; file unsigned |

### 4.1 The two open hazards, stated plainly

1. **A child or a renally-impaired patient receives a dose verdict computed against adult
   maxima, with no indication that it does not apply.** Intended use excludes these
   populations; nothing in the software enforces the exclusion.
2. **An interaction outside the 583-molecule corpus is not detected, and the user is not
   told it was unexamined.** The interface gives no coverage disclosure.

Neither is a bug. Both are the absence of a designed behaviour, and both require a
clinical decision before the behaviour can be written.

---

## 5. What was preserved

Nothing was removed or downgraded.

| Preserved | Evidence |
|---|---|
| All pre-existing tests | 1,068 passing |
| All prior reports and evaluation artefacts | Untouched |
| Working functionality | No feature removed |
| MIT licence and existing notices | Unchanged |
| Protected branch | `master` untouched; all work on `claude/medisaathi-global-platform` |

---

## 6. Prioritised remediation backlog

Sequenced so the next session starts from a work queue, not a status snapshot.

### 6.1 Tier 1 — within engineering control, safety-relevant

| # | Item | Effort | Why first |
|---|---|---|---|
| 1 | **Population gate** with a conservative over-inclusive boundary | 1–2 days | Closes H-09 mechanically; clinical sign-off relaxes later |
| 2 | **Coverage disclosure** in the verdict UI | 1 day | Closes H-02's residual risk |
| 3 | **`country` required** on identity resolution | 1–2 days | Blocks every market; cheap now, expensive later |
| 4 | **Evidence-tier tagging** of every rule row | 1 day | Makes the Tier-5 problem measurable |
| 5 | **Shared rate limiting** (SEC-005) | 1–2 days | Multi-instance breaks the current control |

### 6.2 Tier 2 — infrastructure, gates real patient data

| # | Item | Effort |
|---|---|---|
| 6 | Encryption at rest + key management (SEC-010) | 1 week |
| 7 | Read-access logging + audit export + integrity chain (SEC-009) | 1–2 weeks |
| 8 | CI release gates: clinical suite, tenancy, security | 2–3 days |
| 9 | Dependency / secret / container scanning; SBOM (SEC-011) | 2–3 days |
| 10 | Backup, restore test, DR plan | 1 week |

### 6.3 Tier 3 — enterprise and scale

| # | Item | Effort |
|---|---|---|
| 11 | PostgreSQL migration with RLS | 2–3 weeks |
| 12 | Rule registry with versioning, activation, rollback | 3–4 weeks |
| 13 | API keys, idempotency, quotas, webhooks | 3 weeks |
| 14 | MFA, OIDC/SSO, per-resource role enforcement | 2 weeks |
| 15 | FHIR ingest path | 2–3 weeks |

### 6.4 Tier 0 — not engineering, and on the critical path

| # | Item | Owner |
|---|---|---|
| 0a | **Corpus commercial licence** | Founder + counsel |
| 0b | **Incorporate the company** | Company secretary |
| 0c | **Regulatory classification** | Regulatory consultant |
| 0d | **Appoint a clinical lead** | Founder |

**Tier 0 blocks everything commercial. Tiers 1–3 can proceed in parallel with it and
cannot substitute for it.**

---

## 7. Acceptance criteria against the mission

| Criterion | Status |
|---|---|
| Existing functionality preserved | **Yes** |
| No unapproved changes to protected branches | **Yes** — all work on the feature branch |
| Critical security findings addressed or explicitly blocked | **Partial** — 4 of 13 closed; 9 open and recorded |
| True tenant isolation implemented and tested | **Yes, at application layer**; no RLS |
| Authentication and authorisation implemented | **Authentication yes; per-resource authorisation no** |
| Medication identity errors addressed | **Partial** — model separates concepts; `country` gap open |
| Clinical rule provenance and versioning | **No** — corpus-level only |
| Human review enforced | **Yes** |
| API contracts documented and tested | **Partial** |
| Production database architecture | **No** — SQLite; migration plan documented |
| Privacy and retention controls | **No** — 4 of 32 obligations |
| Observability and operational controls | **No** |
| Backup and restore verified | **No** |
| Critical accessibility issues resolved | **Partial** |
| CI checks pass | **No CI** — suites pass locally |
| No known critical vulnerabilities introduced | **Yes** |
| No secrets committed | **Yes** |
| No fabricated claims in company material | **Yes** — claims register enforced |
| No false compliance or validation statements | **Yes** |

**Non-code acceptance: corporate blueprint ✓ (documents only), clinical governance ✓
(documented), regulatory research ✓ (provisional), commercial playbook ✓, financial model
✓, fundraising materials ✓, acquisition framework ✓, human action register ✓.**

---

## 8. Overall classification

> **`IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED`** and **`BLOCKED`** for commercial use.

| Question | Answer |
|---|---|
| Is the platform production-ready for clinical use? | **No** |
| Is it safe to deploy with real patient data? | **No** |
| Can it be sold today? | **No** — corpus licence is NonCommercial |
| Can it be described as clinically validated? | **No** |
| Is it a defensible technical foundation? | **Yes** |
| Is it a company? | **No** |
