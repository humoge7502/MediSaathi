# MediSaathi — Intended Use and Function Classification Matrix

**Document ID:** CLIN-001
**Version:** 1.0 (provisional)
**Status:** `DOCUMENTED_ONLY` — no function in this matrix has been cleared or classified by a regulator
**Author:** founding engineering function (single-agent)
**Date:** 2026-12-26
**Supersedes:** none

> **READ THIS FIRST.** Nothing in this document is a regulatory determination.
> It is a *preparation artefact*: a function-by-function description of what the
> software does, written so that a qualified regulatory professional can assign
> classifications. Every classification column below is marked
> `REGULATORY_ASSESSMENT_PENDING`. Any reader who takes a row of this table as a
> claim that MediSaathi is "non-device" or "exempt" has misread it. See §6.

---

## 1. Why this document exists

A disclaimer does not determine regulatory status. The question is not what the
product *says about itself*; it is what the product *does*, for whom, with what
output, and with how much human oversight. That question is answered per
function, not per repository — a platform that is non-device for its formulary
lookup can be a medical device for its interaction alerting, and a single
"MediSaathi is not a medical device" statement would be false for at least one
row below.

This document therefore enumerates every function that can influence a clinical
decision or a patient action, and records for each: the intended user, the
intended purpose, the output, the clinical significance, the degree of
automation, the human oversight designed into the workflow, and the evidence
that currently exists. Classification is deliberately left blank for
professional assignment.

---

## 2. System-level intended use statement (proposed, not cleared)

**Proposed intended use.** MediSaathi is a software platform intended for use by
licensed healthcare professionals (physicians, pharmacists, nurses) and, in a
restricted patient-facing mode, by patients and their nominated caregivers. It
is intended to:

1. convert free-text or image prescription content into candidate medication
   identities drawn from a licensed medicine catalogue;
2. present those identities for **human confirmation**, never treating an
   unconfirmed identity as established;
3. screen a confirmed medication list for drug–drug interactions,
   contraindications, duplicate therapy and daily dose limits against a
   versioned, source-attributed rule corpus;
4. present medication reconciliation discrepancies between two medication lists;
5. present the evidence and provenance behind each finding; and
6. support adherence scheduling and caregiver notification for a therapy plan.

**Proposed intended patient population.** Adults. Paediatric, neonatal, pregnancy
and renal/hepatic impairment use is **out of scope** in the current build (§5).

**Proposed intended environment.** Clinic, hospital pharmacy, and community
pharmacy settings, and a patient's own device.

**Explicitly not intended.** MediSaathi is not intended to diagnose, to
prescribe, to select therapy, to determine dose for an individual patient, to
titrate, to discontinue therapy, or to replace professional judgement. It does
not authorise a medication order. It has no outputs that a pharmacy system may
execute without human review.

---

## 3. Function-by-function matrix

Automation level uses a three-value scale:
**A** = the system decides and acts; **B** = the system proposes and a human must
confirm before the proposal is treated as established; **C** = the system
informs only and holds no state that acts.

| ID | Function | Intended user | Output | Clinical significance | Automation | Human oversight in the built workflow |
|---|---|---|---|---|---|---|
| F-01 | Brand/formulary lookup | Professional, patient | Candidate brand rows with molecule, form, ATC | Low–moderate: wrong identity propagates to every downstream check | **C** | None required; read-only search |
| F-02 | Prescription text → candidate medication lines | Professional | Candidate lines with per-field confidence | High: drives F-03..F-07 | **B** | Every low-confidence line is routed to the confirm queue; nothing downstream runs on an unconfirmed line |
| F-03 | Medication identity resolution (brand → molecule → formulation → strength) | Professional | Resolved identity or an explicit `UNKNOWN`/`AMBIGUOUS` state | High: identity is the input to every safety rule | **B** | Queue confirmation required where confidence is below threshold, or more than one candidate survives |
| F-04 | Drug–drug interaction screening | Professional | Severity-banded finding with mechanism and management text and source | High: a missed interaction is a potential harm event | **C** | Findings are advisory; no route writes a prescription change |
| F-05 | Contraindication screening against declared patient context | Professional | Matched contraindication with condition code and source | High | **C** | As F-04; context is patient-declared and displayed with the finding |
| F-06 | Duplicate-therapy / duplicate-ingredient detection | Professional | Duplicate group with member medicines | Moderate–high | **C** | Advisory |
| F-07 | Daily dose-limit check | Professional | Per-molecule daily total vs cap, with the cap's source | High | **C** | Advisory; cap table is a fixed published reference, not patient-specific |
| F-08 | Medication reconciliation comparison | Professional | Discrepancy list (omission, duplication, strength/route/form/frequency difference, unexplained change, uncertain identity) | High | **B** | Every discrepancy carries a human review state; the system never rewrites a medication list |
| F-09 | Confirm-queue review (accept / reject / correct) | Pharmacist, clinician | Recorded decision with reviewer identity and timestamp | High: this is where identity becomes established | **B** | The human *is* the decision; the system records it immutably |
| F-10 | Adherence scheduling and dose action logging | Patient, caregiver | Dose schedule, taken/skipped state, catch-up guidance | Moderate: catch-up guidance is time-based, not dose-based | **B** | Patient acts; guidance is informational and refuses when the window is ambiguous |
| F-11 | Caregiver escalation notification | Caregiver | Escalation event with the patient's missed-dose context | Moderate | **B** | Caregiver acknowledges; the system does not alter therapy |
| F-12 | Grounded copilot Q&A | Professional | Answer restricted to retrieved, cited knowledge chunks, or a refusal | Moderate — **the highest hallucination risk in the product** | **C** | Answer carries citations; refusal on out-of-scope or low-retrieval-quality questions |
| F-13 | Evidence/provenance panel | Professional, auditor | Dataset counts, source list, engine self-test results | Low (informational) but high evidential value | **C** | None |
| F-14 | Organisation analytics | Professional, administrator | Adherence and throughput aggregates | Low clinical, moderate governance | **C** | None |

### 3.1 Functions deliberately absent from the build

These are recorded because their *absence* is a design decision that must
survive future pressure, not an oversight:

- No function proposes a starting dose, a dose adjustment, or a titration.
- No function recommends stopping or switching a medicine.
- No function ranks or selects among therapeutic alternatives.
- No function writes to an external pharmacy or EHR system.
- No function converts a missing patient context into a reassuring finding
  (a missing renal function produces *silence with an explicit gap note*, never
  "no renal contraindication found").

---

## 4. Evidence currently held, per function

This column is the honest part. `INTERNAL` means the repository's own test suite
exercises it. It never means the function has been shown to be clinically
effective.

| Function | Evidence held | Classification of that evidence |
|---|---|---|
| F-01 | Unit tests over the shipped formulary (2,836 brand rows) | `INTERNAL TEST EVIDENCE` |
| F-02 | Fixture suite over 111 prescription fixtures; extraction is sealed in tests | `INTERNAL TEST EVIDENCE` |
| F-03 | Identity tests incl. formulation/salt separation and OCR-confusable handling | `INTERNAL TEST EVIDENCE` |
| F-04 | Rule tests over 9,660 interaction pairs; cross-tier parity suite | `INTERNAL TEST EVIDENCE` |
| F-05 | Rule tests over 1,267 contraindication rows | `INTERNAL TEST EVIDENCE` |
| F-06 | Duplicate-therapy tests incl. combination-product duplication | `INTERNAL TEST EVIDENCE` |
| F-07 | Dose-cap tests over 305 molecules | `INTERNAL TEST EVIDENCE` |
| F-08 | Reconciliation tests | `INTERNAL TEST EVIDENCE` |
| F-09 | Queue transition and ownership tests | `INTERNAL TEST EVIDENCE` |
| F-10 | Interval-law test suite (largest single suite in the repo) | `INTERNAL TEST EVIDENCE` |
| F-11 | Family/escalation route tests | `INTERNAL TEST EVIDENCE` |
| F-12 | Copilot grounding, refusal and prompt-injection tests | `INTERNAL TEST EVIDENCE` |
| F-13 | Engine self-test exposed at `/api/evidence` | `INTERNAL TEST EVIDENCE` |
| F-14 | Analytics route tests | `INTERNAL TEST EVIDENCE` |

**No function holds independent clinical validation.** There is no study, no
adjudicated reference standard, no clinician panel sign-off, and no external
audit. See `docs/clinical/VALIDATION_MASTER_PLAN.md` for what would have to
happen, and `reports/global-platform/CLINICAL_GAP_REGISTER.md` for the gap list.

---

## 5. Population and context limits in the current build

These limits are measured from the code, not aspirational:

| Dimension | Current state | Consequence for intended use |
|---|---|---|
| Paediatrics | No weight-based dosing; `ageYears` is stored but no rule consumes it for dose | Must not be used for patients under 18 |
| Pregnancy / lactation | No pregnancy context codes in the contraindication condition set | Must not be represented as pregnancy-safe screening |
| Renal impairment | No eGFR/CrCl input; no renal dose adjustment | Renal dosing out of scope |
| Hepatic impairment | No hepatic context codes | Out of scope |
| Geriatrics | Age stored, not used by dose rules | No geriatric-specific claim |
| Combination products | Modelled (130 combination brand rows) but duplication logic is the only consumer | Combination risk beyond duplication is not screened |
| Non-English prescriptions | Devanagari/Tamil/Hindi slot sentences exist in the speech bench; extraction is not validated multilingually | Multilingual extraction is `EXTERNAL_VALIDATION_PENDING` |

---

## 6. Regulatory status statement

**MediSaathi holds no regulatory clearance, registration, licence, CE mark, or
510(k) in any jurisdiction.** It has never been submitted for review. It must
not be deployed for clinical use on real patient data until:

1. a qualified regulatory professional has assigned a classification to each
   function in §3;
2. the classifications have been reflected in a QMS conforming to the applicable
   standard;
3. clinical validation per `VALIDATION_MASTER_PLAN.md` has been executed; and
4. the data-licence blocker in `reports/global-platform/DATA_AND_LICENCE_AUDIT.md`
   has been resolved — the current interaction corpus is CC BY-NC-SA, which
   forbids the commercial deployment the business model depends on.

Each row of §3 is `REGULATORY_ASSESSMENT_PENDING`. That label is not a
placeholder; it is the accurate state.

---

## 7. Change control for this document

Any change to a function's output, automation level, or intended user is a
change to this matrix and requires:

1. an update to the affected row, with the prior row retained in the change log
   below;
2. a risk re-assessment per `CLINICAL_RISK_MANAGEMENT.md`;
3. a re-run of the frozen evaluation suite if the function is in the safety
   path; and
4. regulatory review if the change could alter a classification.

### Change log

| Version | Date | Change | Author |
|---|---|---|---|
| 1.0 | 2026-12-26 | Initial matrix; 14 functions enumerated, 5 deliberately absent | founding engineering function |
