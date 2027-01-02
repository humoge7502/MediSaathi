# Privacy Architecture

**Document ID:** GP-003
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — **no privacy programme operates; 4 of 32 obligations are met**
**Date:** 2026-12-26

> **This document designs privacy into the platform. The platform does not yet have a
> privacy programme.** The control-by-control position is in
> `docs/regulatory/PRIVACY_COMPLIANCE_MATRIX.md`; this document is the architectural
> view — where personal data lives, how it flows, and what the design must guarantee
> before the first real patient record.

---

## 1. The design principle

> **Collect the minimum, keep it only as long as required, and be able to prove both.**

Most privacy failures in health software are not breaches. They are accumulations: a
field collected "just in case", a copy kept "for debugging", a log line that captured
more than intended. The architecture must make accumulation difficult, not merely
discouraged.

---

## 2. Data inventory and flow

| Data | Where it originates | Where it is stored | Retention | Special category |
|---|---|---|---|---|
| Patient name | Clinician entry / seed | `Patient.name` | **Undefined** | Yes |
| Age, sex | Clinician entry | `Patient.ageYears`, `sex` | **Undefined** | Yes |
| Declared contexts | Patient/clinician declaration | `Patient.contexts`, `Prescription.contextsJson` | **Undefined** | **Yes — health** |
| Prescription text | Clinician / OCR | `Prescription.rawText` | **Undefined** | **Yes — health**, may contain third-party identifiers |
| Extracted lines + confidence | Perception layer | `Prescription.extractionJson` | **Undefined** | Yes |
| Safety findings | Safety plane | `Prescription.findingsJson` | **Undefined** | Yes |
| Medication list, doses, adherence | Workflow | `TherapyPlan`, `Medication`, `Dose` | **Undefined** | Yes |
| Caregiver name, relation, join code | Patient entry | `CaregiverLink` | **Undefined** | Yes — third party |
| Escalation events | System | `EscalationEvent` | **Undefined** | Yes |
| Reviewer identity | Session | `QueueTransition`, `AuditLog.actorId` | **Undefined** | Personal |
| User email, role, password hash | Registration | `User` | **Undefined** | Personal |
| Session token hash, timestamps | Login | `Session` | Until expiry + no purge | Personal |
| Audit actions | Mutations | `AuditLog` | **Undefined** | Personal, health-adjacent by inference |
| Organisation metrics | Counters | `Metric` | Indefinite | Not personal |

### 2.1 The row that matters most

**`AuditLog` is health-adjacent personal data even without content.** It records that a
named clinician reviewed a named patient's prescription. That inference is subject to
access, retention and erasure obligations in every regime assessed — and an audit log
that can be erased is not an audit log.

This is the conflict recorded as **UD-05**: erasure is a data-subject right, retention
is often a legal obligation, and destroying the audit trail to satisfy the first
destroys the evidence that supports the second.

### 2.2 Data flow, end to end

```
Clinician / patient entry
        │
        ├─► prescription text ──► perception ──► extracted lines
        │        │                                    │
        │        └─ raw text retained ───────────────┘  (needed for audit)
        │
        ├─► identity ──► safety plane ──► findings
        │
        ├─► persistence ──► Prescription / TherapyPlan / Dose
        │
        ├─► audit ──► AuditLog (actor, org, action)
        │
        └─► external model provider?  ──► **NOT PERMITTED until a DPA and no-PHI
                                            commitment exist** (see §5)
```

---

## 3. Architectural guarantees required

These are design properties the code must enforce. Status is measured, not intended.

| # | Guarantee | Mechanism | Status |
|---|---|---|---|
| G-1 | No patient data reachable without an authenticated principal | `guard()` default-deny | **IMPLEMENTED** |
| G-2 | No cross-tenant read | Required `Principal` on `scopeFor` | **IMPLEMENTED** |
| G-3 | Session material cannot be recovered from the database | Token hash stored, never the token | **IMPLEMENTED** |
| G-4 | Passwords cannot be reversed | scrypt with per-row salt and parameters | **IMPLEMENTED** |
| G-5 | Missing context is never rendered as a clean result | Explicit gap state | **IMPLEMENTED** |
| G-6 | Patient data is unreadable at rest | Encryption at rest | **ABSENT** |
| G-7 | Access to patient data is logged, including reads | Read-access logging | **ABSENT** |
| G-8 | A patient's data can be exported in machine-readable form | Export endpoint | **ABSENT** |
| G-9 | A patient's data can be erased or pseudonymised on request | Deletion workflow | **ABSENT** |
| G-10 | Data is deleted at end of retention | Retention job | **ABSENT** |
| G-11 | Data does not leave a jurisdiction without a lawful mechanism | Residency control | **ABSENT** |
| G-12 | No patient data reaches an external model provider without contractual cover | Provider boundary | **PARTIAL** — see §5 |

**Five of twelve guarantees are met.** The five that are met are the ones expressible
purely in application code. The seven that are not are the ones needing storage,
operations, or legal instruments.

---

## 4. Privacy by design and by default

| Principle | How it is expressed | Status |
|---|---|---|
| **Data minimisation** | Endpoints return only what the UI renders; `scopeFor` uses a narrow projection rather than the full row | **PARTIAL** — no field-level classification or policy |
| **Purpose limitation** | Purposes are narrow by construction (screening, reconciliation, adherence) | **PARTIAL** — no recorded purpose set to enforce against |
| **Storage limitation** | — | **ABSENT** |
| **Integrity and confidentiality** | Auth, tenancy, TLS in deployment | **PARTIAL** — no encryption at rest |
| **Accountability** | Audit log records write actions with actor | **PARTIAL** — no records of processing, no DPIA |
| **Privacy by default** | Anonymous access is refused by default | **IMPLEMENTED** |

### 4.1 The one place privacy-by-default is genuinely strong

The authentication default was inverted during this programme: the platform now
**refuses** rather than **permits** when configuration is absent. A deployment that
forgets to configure anything gets a locked door. That is privacy by default expressed
as a safe failure mode, and it is the pattern the remaining controls should follow.

---

## 5. The model-provider boundary

This is the highest-risk external data flow, and it is currently ungoverned.

| Requirement before any patient data reaches an external model | Status |
|---|---|
| Data processing agreement with the provider | **ABSENT** |
| Contractual commitment that data is not used for training | **ABSENT** |
| Residency confirmation | **ABSENT** |
| Minimisation (send only what the task needs) | **PARTIAL** — extraction sends prescription text |
| Ability to disable the external path entirely | **IMPLEMENTED** — deterministic fallback exists |

### 5.1 The architectural position

The deterministic fallback means **the product functions with the external model
disabled.** That is a genuine privacy advantage: a customer who refuses to permit
external processing can still be served, at reduced extraction quality.

This must be stated as a deployment option, not assumed. Until a DPA exists, the
external path **must not be enabled for patient data** — the product must run on the
deterministic path only.

### 5.2 What must never be sent

Identifiable health information to an external provider without privacy, contractual,
security and legal cover. This includes prescription text, which routinely contains a
patient's name, age and the prescriber's identity.

---

## 6. Consent and lawful basis

| Regime | Requirement | Status |
|---|---|---|
| GDPR | Art. 6 basis + Art. 9(2) condition per purpose | **ABSENT** |
| DPDP (India) | Consent notice, purpose, withdrawal | **ABSENT** |
| PDPA (Singapore) | Consent / notification obligation | **ABSENT** |
| HIPAA (US) | Not a consent regime, but authorisation for non-treatment uses | **ABSENT** |

**No consent policy and no lawful-basis register exist.** In a hospital
deployment the clinician's care relationship may supply the basis; in a direct
patient-facing mode it will not. That distinction (UD-07) determines whether consent is
required at all, and it is unresolved.

**What was added (P5-16, 2026-12-30):** the web tier now has an append-only
**consent record register** — `ConsentRecord` (patient, type ∈
`care_management | caregiver_sharing | follow_up_contact`, status ∈
`granted | withdrawn`, a free-text policy label, recorder, note) with
`recordConsent` / `listConsents` (`src/lib/consents.ts`) and `GET/POST
/api/consents` (clinical roles, organisation-scoped). It records what a clinician
says the patient decided; it **does not establish a lawful basis, is not
consulted by any workflow** (`enforced: false` is returned by the list), the
type vocabulary is provisional, and there is no retention schedule, withdrawal
sweep or data-subject rights path. The API tier separately carries a pseudonymous
ABDM-vocabulary `consent_artifacts` stub (`apps/api/app/consent.py`). Neither is
a DPDP/GDPR compliance artefact.

---

## 7. Data subject rights

| Right | Status | Blocked by |
|---|---|---|
| Access / export | **ABSENT** | No export endpoint |
| Rectification | **PARTIAL** | Clinician can correct identity; no subject-facing path |
| Erasure | **ABSENT** | UD-05 conflict |
| Restriction | **ABSENT** | No state flag |
| Portability | **ABSENT** | No machine-readable export |
| Object | **ABSENT** | No mechanism |
| Automated decision-making explanation | **PARTIAL** | Findings carry source and rationale; no subject-facing explanation |

### 7.1 The conflict that must be resolved before any of these is built

**Erasure cannot be implemented safely until the retention schedule exists.** Building a
delete cascade now would destroy the audit trail; building nothing leaves the company
non-compliant. The correct resolution — pseudonymise on erasure, retain the clinical
event — requires deciding *which field is the identifier*, which is a governance
decision, not an engineering one.

---

## 8. Residency and transfers

| Market | Residency requirement | Status |
|---|---|---|
| India | DPDP; sectoral expectations | Not assessed |
| EU/UK | Transfer mechanism required for data leaving the region | **Not assessed** |
| Singapore | PDPA transfer conditions | **Not assessed** |
| US | State-level variation | **Not assessed** |

**No residency control exists.** A single-region deployment cannot serve a customer
that requires in-country data. Retrofitting residency into a single-tenant schema is
expensive; the tenant-level field should exist before the second market.

---

## 9. Privacy operations required

| Process | Status |
|---|---|
| Privacy notice per jurisdiction | **ABSENT** |
| Records of processing (Art. 30) | **ABSENT** |
| DPIA for the first deployment | **ABSENT** |
| Processor agreements and subprocessor list | **ABSENT** |
| DPO appointment or assessment | **ABSENT** |
| Breach response with a tested clock | **ABSENT** |
| Subject-request handling with a clock | **ABSENT** |
| Vendor inventory | **ABSENT** |
| Training for staff handling patient data | **ABSENT** |

---

## 10. The path to a defensible privacy posture

| Phase | Work | Gates |
|---|---|---|
| 1 | Resolve UD-05; write the retention schedule | Any deletion workflow |
| 2 | Encryption at rest + key management | Real patient data |
| 3 | Read-access logging | Breach scoping |
| 4 | Export and pseudonymisation-on-erasure | Subject rights |
| 5 | Consent artefact + privacy notice | Direct patient-facing use |
| 6 | DPIA + records of processing + DPA templates | Any EU/UK deployment |
| 7 | Residency control | Any second market |
| 8 | Vendor inventory + subprocessor disclosure | Enterprise procurement |

**Phases 1–4 gate any deployment with real patient data.** Phases 5–6 gate any
patient-facing or EU/UK deployment. Phase 7 gates international expansion.

---

## 11. What must never be claimed

| Claim | Status |
|---|---|
| "GDPR compliant" | 4 of 32 obligations met |
| "DPDP compliant" | No consent, no notice, no DPO |
| "HIPAA compliant" | No BAA, no breach process, no risk analysis |
| "Privacy by design" | 5 of 12 architectural guarantees met |
| "Data is encrypted" | In transit only, and not enforced by the application |
| "Patients can request deletion" | Not implemented |
