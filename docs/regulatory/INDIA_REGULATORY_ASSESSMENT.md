# India — Regulatory Assessment (Provisional)

**Document ID:** REG-IN-001
**Version:** 0.1 — **PROVISIONAL, SOURCES UNVERIFIED AT DATE OF WRITING**
**Status:** `DOCUMENTED_ONLY` · `REGULATORY_ASSESSMENT_PENDING` · `HUMAN_APPROVAL_REQUIRED`
**Date:** 2026-12-26
**Author:** founding engineering function (not a qualified regulatory professional)

> **Verification warning.** Live retrieval of official sources failed during this
> session (`HTTP 402`, see `reports/global-platform/REGULATORY_RESEARCH_LOG.md`
> §1). No URL below was opened and confirmed. No document version or section
> number has been invented; where a document is named it is named because the
> instrument is stable and well known, not because it was checked today. **This
> file is a briefing document for a qualified Indian regulatory consultant, not a
> legal opinion and not a filing basis.**

---

## 1. Scope of this assessment

MediSaathi is intended for deployment in India first among all markets. This
document addresses only one question: **under what Indian instrument, if any,
would each function of the platform be regulated, and what would have to be true
before a lawful commercial clinical deployment in India.**

It does not address tax, corporate structure, employment law or data-residency
obligations beyond the privacy cross-reference in §6.

---

## 2. The instruments that plausibly apply

| Instrument | Why it may apply | Status |
|---|---|---|
| **Medical Devices Rules, 2017** (as amended), made under the Drugs and Cosmetics Act, 1940 | Software meeting the definition of a medical device, including Software as a Medical Device (SaMD), is regulated as a device. CDSCO has published guidance treating certain software as a device. | To verify with consultant |
| **CDSCO guidance on medical device software / SaMD** | Governs classification and the registration route (licence to manufacture for sale, or import licence, depending on whether the software is developed in India or abroad) | To verify |
| **Drugs and Cosmetics Act, 1940 / Rules, 1945** | Applies if any output could be characterised as a drug recommendation or as drug information subject to advertising controls | To verify |
| **Digital Personal Data Protection Act, 2023** | Applies to processing of digital personal data, including health data. Health data is not a separate "sensitive" category under DPDP as enacted, but the Act's obligations on consent, purpose limitation and security apply fully | To verify current rules status |
| **Drugs and Magic Remedies (Objectionable Advertisements) Act, 1954** | Constrains public claims about drugs and remedies; relevant to any patient-facing marketing | To verify |
| **Telemedicine Practice Guidelines (2020, as amended)** | Applies to registered medical practitioners practising telemedicine; relevant only if MediSaathi is positioned as enabling a teleconsultation | To verify applicability |

**The single most important open question.** Whether a deterministic
interaction/contraindication/dose checker that is *advisory to a prescriber* is
a regulated device in India, or whether it sits outside the device definition as
a reference tool. This determines whether the product requires a licence before
first commercial use, and it is not a question this document can answer.

---

## 3. Function-level provisional view

Cross-referenced to the function IDs in `docs/clinical/INTENDED_USE.md` §3.
**No row here is a classification.** Each is a hypothesis for the consultant to
confirm or reject.

| Function | Provisional hypothesis | Confidence | Why uncertain |
|---|---|---|---|
| F-01 Formulary lookup | Likely outside device definition — reference information, no patient-specific output | Moderate | Depends on whether "medication information" is treated as drug information rather than device output |
| F-02 Prescription text extraction | Likely in scope if it feeds a clinical function | Low | Extraction alone may be a data-processing step; the aggregate system is what matters |
| F-03 Identity resolution | Likely in scope | Low | Identity errors propagate to safety output |
| F-04 Interaction screening | **Most likely in scope** | Moderate | Patient-specific? No — a pair check is not patient-specific unless context is applied. This is the crux |
| F-05 Contraindication screening | **Most likely in scope** | Low–moderate | This *is* patient-context-specific |
| F-06 Duplicate detection | Likely in scope | Low | Same reasoning as F-04 |
| F-07 Dose-limit check | Likely in scope if any patient attribute is used | Low | Currently molecule-level only, not patient-specific |
| F-08 Reconciliation | Likely in scope | Low | Produces a clinically actionable discrepancy list |
| F-09 Review queue | Likely in scope as part of the device | Low | The human decision surface is part of the system |
| F-10 Adherence scheduling | Possibly outside device definition | Low | Reminders are not diagnosis or treatment |
| F-11 Caregiver escalation | Possibly outside device definition | Low | Notification, not decision |
| F-12 Copilot | **Highest uncertainty** | Very low | Generative output that explains clinical content is the least settled area in every jurisdiction |
| F-13 Evidence panel | Likely outside | Moderate | Informational |
| F-14 Analytics | Likely outside | Moderate | Administrative |

**Reading the pattern.** The platform is not uniformly in or out. A submission
strategy that treats it as one device is likely wrong; a strategy that treats it
as no device is likely wrong. The realistic outcome is a **core regulated
function set** (F-04 through F-09, plus F-12 pending) with surrounding
non-regulated workflow.

---

## 4. What would have to be true before a lawful Indian clinical deployment

Ordered by dependency, not by effort.

1. **Device classification confirmed** by a qualified Indian regulatory
   professional, per function, with the instrument and section cited.
2. **Licence route determined** — manufacturing licence under MDR 2017 if
   developed in India, or import licence if supplied from abroad. This
   determination has corporate-structure consequences (§5).
3. **QMS established** conforming to the applicable schedule of MDR 2017 (which
   is aligned with ISO 13485). See `docs/regulatory/QUALITY_MANAGEMENT_PLAN.md`.
4. **Clinical evidence generated** sufficient for the classification — see
   `docs/clinical/VALIDATION_MASTER_PLAN.md`. For a Class B/C device this is not
   optional.
5. **Data-licence blocker resolved.** The interaction corpus is CC BY-NC-SA and
   cannot be part of a controlled data supply for a commercial device. See
   `reports/global-platform/DATA_AND_LICENCE_AUDIT.md`.
6. **DPDP obligations met** — consent artefact, purpose limitation, breach
   notification, data-principal rights, and a lawful basis recorded per data
   category. See `docs/regulatory/PRIVACY_COMPLIANCE_MATRIX.md`.
7. **Post-market surveillance and vigilance** process operating, including
   adverse-event reporting to CDSCO for the licensed device.
8. **Labelling and claims reviewed** — every public statement about accuracy,
   safety or performance checked against evidence actually held.

**None of items 1–8 is satisfied today.** Items 5 and 8 are the ones most likely
to be discovered late and expensively.

---

## 5. Corporate structuring interaction

The licence route in item 2 above depends on where the device is *manufactured*
for regulatory purposes. An India-incorporated operating company developing and
supplying the software in India faces a different route from a foreign entity
importing it. This is a legal/tax structuring question with regulatory
consequences, and it must be settled **before** incorporation, not after.

Recorded in `reports/global-platform/UNRESOLVED_DECISIONS.md` as UD-02.
`HUMAN_APPROVAL_REQUIRED` — company secretary and regulatory counsel jointly.

---

## 6. Privacy cross-reference

India's DPDP Act 2023 governs the processing of digital personal data. MediSaathi
processes, at minimum: patient name, age, sex, declared clinical contexts,
prescription text (which frequently contains a prescriber's identity and a
patient's identifying details), medication history, and caregiver contact
details.

The platform's current technical position on each obligation is in
`docs/regulatory/PRIVACY_COMPLIANCE_MATRIX.md`. That document records what is
implemented, what is documented-only, and what requires human action. It does not
claim DPDP compliance, because compliance is an organisational determination
including contracts, notices and a grievance mechanism that the software cannot
supply by itself.

---

## 7. Unresolved questions for the consultant

Numbered so they can be answered individually and closed.

| # | Question | Why it matters |
|---|---|---|
| Q-IN-1 | Is an advisory drug-interaction checker a "medical device" under MDR 2017 as amended? Cite the provision. | Determines whether a licence is required at all |
| Q-IN-2 | If yes, what risk class, and under which classification rules? | Determines QMS depth and evidence burden |
| Q-IN-3 | Does patient-context-specific contraindication checking change the answer from Q-IN-1? | May split the product into regulated and unregulated parts |
| Q-IN-4 | Is generative "explain this finding" output regulated separately from the deterministic finding? | The copilot is the highest-uncertainty component |
| Q-IN-5 | What is the licence route for software developed in India but also supplied to Indian users from a foreign server? | Corporate structure |
| Q-IN-6 | Are there advertising-law constraints on stating measured sensitivity/specificity figures publicly? | Marketing claims |
| Q-IN-7 | What post-market reporting obligations attach to the class determined in Q-IN-2? | Operating cost and process design |
| Q-IN-8 | Does the DPDP Act's current rules status require a consent manager, and does health data trigger any additional obligation? | Privacy architecture |

---

## 8. Status summary

| Item | State |
|---|---|
| Instruments identified | Yes — 6, listed §2 |
| Instruments verified against source | **No** — retrieval unavailable |
| Function classification | **No** — hypotheses only, §3 |
| Licence route determined | **No** |
| QMS in place | **No** — plan only |
| Clinical evidence | **No** — plan only |
| Data licence clear | **No** — blocked on the interaction corpus |
| Lawful to deploy clinically in India today | **No** |

`REGULATORY_ASSESSMENT_PENDING`. `HUMAN_APPROVAL_REQUIRED`.
