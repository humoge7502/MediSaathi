# Privacy Compliance Matrix

**Document ID:** REG-PRIV-001
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` · `HUMAN_APPROVAL_REQUIRED` for every row marked as organisational
**Date:** 2026-12-26
**Author:** founding engineering function

> **This document does not claim compliance with any privacy regime.** It records,
> obligation by obligation, what the software implements, what exists only as a
> written intention, and what requires an organisational act the code cannot
> perform. Read the "State" column, never the section heading.

---

## 1. Data categories processed

Measured from the schema and the routes, not from intent.

| Data category | Where it lives | Special category? | Lawful basis needed |
|---|---|---|---|
| Patient name | `Patient.name` | Yes — health-adjacent identifier | Yes |
| Patient age, sex | `Patient.ageYears`, `Patient.sex` | Yes — health-adjacent | Yes |
| Declared clinical contexts (e.g. `heart_failure`) | `Patient.contexts`, `Prescription.contextsJson` | **Yes — health data** | Art. 9 / DPDP / PDPA |
| Prescription text (free text) | `Prescription.rawText` | **Yes — health data**, may contain prescriber and third-party identifiers | Yes |
| Extracted medication lines and confidence | `Prescription.extractionJson` | Yes — health data | Yes |
| Safety findings | `Prescription.findingsJson` | Yes — health data | Yes |
| Medication history, doses, adherence | `TherapyPlan`, `Medication`, `Dose` | Yes — health data | Yes |
| Caregiver name, relation, join code | `CaregiverLink` | Yes — third-party data | Yes — plus a basis for the third party |
| Escalation events | `EscalationEvent` | Yes | Yes |
| User email, password hash, role | `User` | Personal data (not health) | Yes |
| Session token hash, timestamps | `Session` | Personal data | Yes |
| Audit log (actor, action, org) | `AuditLog` | Personal data, may be health-adjacent by inference | Yes |
| Metrics counters | `Metric` | Aggregated; not personal | No |

**The most under-appreciated category is the last one before metrics.** The audit
log records *which actor did what to which record*. Even without content, that
metadata reveals that a named clinician reviewed a named patient's prescription —
which is health-adjacent personal data and is subject to access, retention and
erasure obligations in every regime below.

---

## 2. Obligation matrix

Legend for **State**:
`IMPLEMENTED` = code enforces it and a test proves it ·
`PARTIAL` = some mechanism exists, gaps named ·
`ABSENT` = no mechanism ·
`ORGANISATIONAL` = cannot be satisfied by code; requires a human/legal act.

### 2.1 Lawful basis and transparency

| # | Obligation | Regimes | State | Evidence / gap |
|---|---|---|---|---|
| P-01 | Record the lawful basis per processing purpose | GDPR Art. 6/9, DPDP, PDPA | **ABSENT** | No lawful-basis register exists. Requires organisational decision. |
| P-02 | Provide a privacy notice to data subjects | All | **ABSENT** | No notice text in the product. |
| P-03 | Capture and record consent where consent is the basis | GDPR, DPDP, PDPA | **ABSENT** | No consent artefact, no consent version, no withdrawal path. |
| P-04 | Purpose limitation — use data only for the recorded purpose | All | **PARTIAL** | The product's purposes are narrow by construction; there is no recorded purpose set to enforce against. |
| P-05 | Record of processing activities | GDPR Art. 30, UK GDPR | **ABSENT** | Organisational. |
| P-06 | Data Protection Impact Assessment | GDPR Art. 35, UK GDPR | **ABSENT** | Required before any EU/UK deployment; clinical decision support is high-risk by nature. |

### 2.2 Data subject rights

| # | Obligation | State | Evidence / gap |
|---|---|---|---|
| P-07 | Right of access — export a subject's data | **ABSENT** | No export endpoint. The schema supports a query; the workflow does not exist. |
| P-08 | Right to rectification | **PARTIAL** | Clinicians can correct medication identity through the confirm queue; there is no subject-facing rectification path. |
| P-09 | Right to erasure | **ABSENT** | No deletion workflow. Deleting a `Patient` row would orphan prescriptions and audit rows by foreign key. |
| P-10 | Right to restrict processing | **ABSENT** | No state flag exists. |
| P-11 | Right to data portability | **ABSENT** | No machine-readable export. |
| P-12 | Right to object | **ABSENT** | No mechanism. |
| P-13 | Respond within the statutory period (1 month GDPR; 30 days DPDP) | **ABSENT** | No request-handling process or clock. |

**Note on P-09 (erasure) — the genuine design conflict.** An audit log that can
be erased is not an audit log. Health-record retention obligations in most
jurisdictions *require* retention for years after care. A naive erasure
implementation that cascades through `AuditLog` would destroy the evidential
record that the clinical governance programme depends on. The correct design is
a **retention schedule with pseudonymisation on erasure** (retain the clinical
event, remove the direct identifier), which is a governance decision plus a
schema change — not a delete button. Recorded as UD-05.

### 2.3 Security of processing

| # | Obligation | State | Evidence / gap |
|---|---|---|---|
| P-14 | Authentication before access to personal data | **IMPLEMENTED** | `src/lib/auth-gate.ts`; enforced on all 11 patient-data routes; default-deny unless `MEDISAATHI_AUTH_DEV_OPEN=1`. Verified by 550 passing web tests + 518 API tests. |
| P-15 | Authorisation / tenant isolation | **IMPLEMENTED** | `scopeFor()` requires a `Principal` with a required `organizationId`; `tests/tenancy.test.ts` proves cross-tenant isolation. |
| P-16 | Encryption in transit | **PARTIAL** | No HSTS or redirect enforcement in the application (SEC-008). Deployment-dependent. |
| P-17 | Encryption at rest | **ABSENT** | SQLite file unencrypted. Requires storage-layer decision + key management. |
| P-18 | Key management and rotation | **ABSENT** | No secret management (SEC-010). |
| P-19 | Pseudonymisation where feasible | **ABSENT** | Identifiers stored directly. |
| P-20 | Audit logging of access to personal data | **PARTIAL** | `audit()` records key actions with actor + org (SEC-009). No read-access logging, no export, no integrity chain, no retention. |
| P-21 | Session security (expiry, revocation) | **IMPLEMENTED** | Idle 8h + absolute 30d caps; hashed tokens; revocation on logout and password change. |
| P-22 | MFA | **ABSENT** | Not implemented. |
| P-23 | Secure password storage | **IMPLEMENTED** | scrypt (N=2^15, r=8, p=1), encoded with parameters, timing-safe compare. |
| P-24 | Breach detection and notification | **ABSENT** | No process. Statutory clocks (72h GDPR, 72h PDPA, DPDP rules) cannot be met without one. |
| P-25 | Vulnerability and dependency scanning | **ABSENT** | SEC-011. No SAST/DAST/dependency scan in CI. |

### 2.4 Transfers and residency

| # | Obligation | State | Gap |
|---|---|---|---|
| P-26 | Transfer mechanism for data leaving the jurisdiction | **ABSENT** | Not assessed. Blocks non-EU hosting for EU subjects. |
| P-27 | Data residency configuration | **ABSENT** | No tenancy-level residency control. |
| P-28 | Processor agreements (DPA) with subprocessors | **ABSENT** | No vendor inventory. |
| P-29 | Subprocessor disclosure | **ABSENT** | No list. |

### 2.5 Retention

| # | Obligation | State | Gap |
|---|---|---|---|
| P-30 | Defined retention period per data category | **ABSENT** | No schedule. |
| P-31 | Automated deletion at end of retention | **ABSENT** | None. |
| P-32 | Backup retention and destruction | **ABSENT** | No backup policy (OPS gap). |

---

## 3. Tally

| State | Count | Which |
|---|---|---|
| `IMPLEMENTED` | 4 | P-14, P-15, P-21, P-23 |
| `PARTIAL` | 4 | P-04, P-08, P-16, P-20 |
| `ABSENT` | 24 | everything else |
| `ORGANISATIONAL` (subset of absent) | ~12 | basis, notices, DPIAs, DPAs, breach process, records |

**Four of thirty-two obligations are fully met.** The four that are met are the
ones that were cheapest to meet in code and most visible to a security
questionnaire: authentication, tenancy, session lifecycle, password storage.
The unmet twenty-eight are, in the main, the ones that require a legal and
operational programme rather than an engineering change.

This asymmetry is exactly the shape a procurement security review is designed to
expose, and it is why the honest summary is: **the platform has good access
control and no privacy programme.**

---

## 4. What must happen before real patient data

Ordered by dependency. None of these is optional for the first clinical
deployment.

1. **Retention schedule** agreed per data category, with the audit-log conflict at
   P-09 resolved as pseudonymisation rather than deletion. (Governance + schema)
2. **Erasure and export workflows** implemented against that schedule.
3. **Consent artefact** — versioned, withdrawable, recorded per subject.
4. **Privacy notice** written and served per jurisdiction.
5. **Lawful-basis register** completed.
6. **DPIA** performed for the first deployment jurisdiction.
7. **Breach response process** written, with a named owner and a tested clock.
8. **Encryption at rest** and **key management** implemented.
9. **DPA templates** and subprocessor inventory.
10. **Vendor inventory** covering every external processor, including any model
    provider.

---

## 5. Forward references

- Retention and audit integrity: `TECHNICAL_DEBT_REGISTER.md` SEC-009.
- Tenant isolation evidence: `tests/tenancy.test.ts`.
- Security control evidence for future assessment:
  `docs/global-platform/SECURITY_ARCHITECTURE.md` (control-evidence matrix).
- Unresolved governance decisions: `reports/global-platform/UNRESOLVED_DECISIONS.md`
  UD-05 (erasure vs audit) and UD-06 (residency).
