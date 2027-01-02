# Platform Roadmap

**Document ID:** GP-007
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — a sequenced plan with explicit gates; no item is committed to a date
**Date:** 2026-12-26

> **No dates are given, deliberately.** Every phase below is gated on a dependency, not
> on a calendar. A roadmap with dates that ignores the corpus licence and the regulatory
> classification would be a fiction that creates pressure to ship an unsafe product on
> schedule. The gates are the plan.

---

## 1. How to read this roadmap

| Element | Meaning |
|---|---|
| **Phase** | A body of work with a single coherent goal |
| **Gate** | What must be true before the phase’s output may be used |
| **Exit criterion** | The observable fact that proves the phase is done |
| **Blocked by** | The dependency that is not under engineering control |

A phase is not "done" because the code is written. It is done when its exit criterion is
observable and its gate is satisfied.

---

## 2. Phase status summary

| Phase | Goal | Status |
|---|---|---|
| **0 — Baseline** | Repository audit, isolated branch, risk registers | **Complete** |
| **1 — Safety and data foundations** | Close patient-safety gaps; establish provenance | **Partial** |
| **2 — Security and tenancy** | Production-grade access control | **Partial** |
| **3 — Enterprise platform** | Multi-facility, entitlements, API hardening | **Not started** |
| **4 — Clinical evidence** | Rule registry, validation infrastructure | **Partial** |
| **5 — AI and interoperability** | Provider-neutral AI, FHIR, catalogue adapters | **Partial** |
| **6 — Production operations** | IaC, CI/CD, observability, DR | **Not started** |
| **7 — Commercial platform** | Plans, metering, billing integration points | **Not started** |
| **8 — Company and fundraising** | Corporate, financial, commercial blueprint | **Complete** |
| **9 — Verification and handover** | Full test run, audit, handover | **In progress** |

---

## 3. Phase 1 — Safety and data foundations

**Goal:** the two gaps whose failure mode is invisible to the user are closed, and every
rule has provenance.

| # | Item | Status | Owner | Blocked by |
|---|---|---|---|---|
| 1.1 | **Population gate** — refuse dose/contraindication verdicts for paediatric, pregnancy, renal, hepatic patients | **Absent** | Eng + Clinical | Clinical sign-off on boundary (H-05) |
| 1.2 | **Corpus coverage disclosure** — state what was not checked | **Absent** | Eng + Clinical | Wording approval (H-06) |
| 1.3 | Rule ID and version in the schema | **Absent** | Eng | — |
| 1.4 | Evidence-tier tagging of every rule row | **Absent** | Eng | — |
| 1.5 | Exclude or disclose Tier-5 templated pairs | **Absent** | Eng + Clinical | Clinical decision on templated content |
| 1.6 | Corpus licence resolution | **Blocked** | Founder + counsel | UD-01 |
| 1.7 | Per-rule reviewer attribution | **Absent** | Clinical | Clinical Lead appointment (H-04) |
| 1.8 | Rule review/expiry dates | **Absent** | Clinical | H-04 |
| 1.9 | `country` required on identity resolution | **Absent** | Eng | — |

### 3.1 The exit criterion for phase 1

> A clinician using the product on a patient outside the intended population is told so,
> explicitly, before any verdict is rendered — and a rule can be traced to its source,
> version and reviewer.

**Items 1.1, 1.3, 1.4 and 1.9 are entirely within engineering control** and can proceed
now with conservative defaults. Items 1.6, 1.7 and 1.8 require humans.

### 3.2 Why 1.5 matters more than its rank suggests

The corpus mixes sourced rows with "pharmacology-templated" pairs the repository itself
derived, and they are indistinguishable in the output. A portion of the clinical result
therefore rests on the company's own inference presented as cited evidence. Tagging is
engineering work; the decision to exclude or disclose is clinical.

---

## 4. Phase 2 — Security and tenancy

| # | Item | Status | Blocked by |
|---|---|---|---|
| 2.1 | Authentication on every patient-data route | **Complete** | — |
| 2.2 | Tenant isolation via required `Principal` | **Complete** | — |
| 2.3 | Shared rate limiting (survives multi-instance) | **Partial** — same-host SQLite shared store for both tiers (opt-in, 2026-12-28); cross-host Redis absent | Redis / SEC-005 |
| 2.4 | Encryption at rest + key management | **Absent** | SEC-010 |
| 2.5 | Read-access logging | **Absent** | SEC-009 |
| 2.6 | Audit export + integrity chain | **Absent** | SEC-009 |
| 2.7 | PostgreSQL migration with row-level security | **Absent** | TD-9 |
| 2.8 | Upload hardening + malware scan integration point | **Absent** | SEC-013 |
| 2.9 | Retention and deletion workflow | **Blocked** | UD-05 |
| 2.10 | MFA and OIDC/SSO | **Absent** | Commercial priority |
| 2.11 | Dependency / secret / container scanning in CI | **Absent** | SEC-011 |

### 4.1 The exit criterion for phase 2

> A patient record is unreadable without a key the application does not hold, every read
> is attributable to a principal, and a multi-instance deployment rate-limits correctly.

**Phases 2.3, 2.4 and 2.5 gate any deployment with real patient data.**

---

## 5. Phase 3 — Enterprise platform

| # | Item | Status |
|---|---|---|
| 3.1 | Organisation management (multi-facility, departments) | Partial — org exists, facilities absent |
| 3.2 | User invitation flow | Absent |
| 3.3 | Configurable per-resource role enforcement | Absent — roles exist, not enforced per route |
| 3.4 | Reviewer assignment and escalation | Partial |
| 3.5 | API keys with rotation, revocation, lifecycle | Absent |
| 3.6 | Idempotency keys on mutating endpoints | Absent |
| 3.7 | Pagination + structured error envelope across the API | Partial |
| 3.8 | Webhooks with signing, retry, dead-letter | Absent |
| 3.9 | Usage metering and quota reporting | Absent |
| 3.10 | Data export and deletion workflows | Absent |
| 3.11 | Review priority model for reconciliation | Absent |

### 5.1 Exit criterion

> An enterprise customer can be onboarded, metered, audited and offboarded without
> engineering involvement.

---

## 6. Phase 4 — Clinical evidence infrastructure

| # | Item | Status | Blocked by |
|---|---|---|---|
| 4.1 | Rule registry: version, activation, rollback, conflict detection | **Absent** | — |
| 4.2 | Frozen evaluation suites | **Exists** | — |
| 4.3 | Parity harness | **Exists** — not re-executed this programme | — |
| 4.4 | Dataset registry with licence and provenance | Partial | — |
| 4.5 | Annotation workflow with disagreement tracking | **Absent** | H-20 |
| 4.6 | Blind evaluation and train/test separation | **Absent** | H-20 |
| 4.7 | Confidence intervals and stratified error reporting | **Absent** | — |
| 4.8 | Calibration curves | **Absent** | — |
| 4.9 | Study A (identity) | **Not run** | H-19, H-20, corpus licence |
| 4.10 | Study B (screening) | **Not run** | H-19, H-20 |
| 4.11 | Study C (reconciliation) | **Not run** | H-19, H-20 |
| 4.12 | Study D (prospective) | **Not designed beyond protocol** | Institution, ethics |

### 6.1 The exit criterion that matters

> A number quoted externally has an n, a confidence interval, a corpus version, an engine
> SHA, a reference standard and a stratification — or it is not quoted.

**Phase 4 is the moat-building phase.** The rule registry (4.1) is the asset a strategic
acquirer pays a premium for, and it is the one item in this phase that does not depend on
a human outside the company.

---

## 7. Phase 5 — AI and interoperability

| # | Item | Status |
|---|---|---|
| 7.1 | Provider-neutral AI interface | Partial — abstraction exists |
| 7.2 | Grounded copilot with citation verification | Implemented |
| 7.3 | Prompt-injection resistance | Implemented — 43-case suite |
| 7.4 | Emergency escalation wording approved | **Absent** — H-07 |
| 7.5 | Model-version traceability and failover | Partial |
| 7.6 | FHIR export | Implemented |
| 7.7 | FHIR ingest | **Absent** |
| 7.8 | RxNorm live adapter | Absent — static map only |
| 7.9 | dm+d adapter | Absent |
| 7.10 | Country configuration | Absent |
| 7.11 | ABDM integration | **Absent — requires registration and authorisation** |

---

## 8. Phase 6 — Production operations

| # | Item | Status |
|---|---|---|
| 8.1 | Infrastructure as code | Absent |
| 8.2 | CI release gates (clinical + security) | Absent |
| 8.3 | Centralised observability (logs, metrics, traces) | Absent |
| 8.4 | Alerting | Absent |
| 8.5 | Backup and restore, tested | Absent |
| 8.6 | Disaster recovery plan | Absent |
| 8.7 | Deployment runbook | Absent |
| 8.8 | Production deployment disabled by default | Absent |

### 8.1 The gate that must be built before any deployment

**8.8 — production deployment disabled by default until the human release checklist is
satisfied.** The deployment configuration currently has no such interlock. A build
succeeding must not be sufficient to deploy a clinically actionable system.

---

## 9. Phase 7 — Commercial platform

Plans, entitlements, usage metering, invoice integration points, trial state, renewal
reminders, CRM templates, pilot workflows, customer success. **All absent.** None may be
built to process real payments without authorised configuration.

---

## 10. Phase 8 — Company and fundraising

| Item | Status |
|---|---|
| Corporate blueprint | **Complete** (documents; company not incorporated) |
| Clinical governance programme | **Complete** (documents; no committee) |
| Regulatory research | **Complete to the limit of available sources** (provisional) |
| Commercial playbook | **Complete** |
| Financial model | **Complete** (assumptions labelled) |
| Fundraising materials | **Complete** |
| Acquisition-readiness framework | **Complete** |
| Human action register | **Complete** |

---

## 11. The critical path

```
Incorporate (H-02)
      │
      ├─► Corpus licence (H-01) ──► any lawful revenue
      │
      ├─► Regulatory classification (H-03) ──► any honest statement of what is sold
      │
      └─► Clinical Lead (H-04) ──► any signed rule; any hospital approval
                        │
                        └─► Discovery (H-15) ──► any demand evidence
                                      │
                                      └─► Investors (H-16)
```

**Every phase of engineering work above can proceed in parallel with this critical path,
and none of it can substitute for it.** That asymmetry is the defining fact of the
company’s current position.

---

## 12. What is not on the roadmap, and why

| Not planned | Reason |
|---|---|
| Handwriting OCR in the validated path | Never validated; presenting it as reliable would be a safety claim |
| Weight-based or renal dosing | Would change the device classification |
| Autonomous dose adjustment | Policy prohibition |
| Consumer app | No revenue model; direct patient-safety surface |
| Multi-market simultaneous launch | Would produce several half-products |
| Any feature ranked below a safety gap | The veto rule in `PRODUCT_STRATEGY.md` §4.1 |
