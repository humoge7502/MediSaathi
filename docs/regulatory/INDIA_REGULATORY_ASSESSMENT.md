# India — Regulatory Assessment (Provisional)

**Document ID:** REG-IN-001
**Version:** 0.2 — CDSCO Medical Device Software guidance primary source verified; classification still pending
**Status:** `DOCUMENTED_ONLY` · `REGULATORY_ASSESSMENT_PENDING` · `HUMAN_APPROVAL_REQUIRED`
**Date:** 2026-12-28
**Author:** founding engineering function (not a qualified regulatory professional)

> **Verification status.** On 2026-12-28 the official CDSCO **Guidance Document
> on Medical Device Software** (Doc No. CDSCO/MD/GD/MDSW/01/2026) was fetched
> from cdsco.gov.in (HTTP 200; SHA-256
> `1733B7A1F2F58A92B89A066D22678A3735B00518A3C6C66EA8BAB98553EBBFFE`) and its text
> extracted page by page. The official CDSCO **Public Notices** page lists
> "Guidance document on Medical Device Software under MDR-2017" with release
> date **2026-Jul-21**. Those primary-source facts are recorded in §2.1 and the
> verification record in `reports/global-platform/REGULATORY_RESEARCH_LOG.md`
> §7. **This verifies the guidance text, not the statutory MDR-2017 text, not
> the classification of any MediSaathi function, and not any licence or
> approval.** Other instruments remain unverified at source. This remains a
> briefing document for a qualified Indian regulatory consultant, not a legal
> opinion and not a filing basis.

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
| **CDSCO medical device software guidance** — `Guidance Document on Medical Device Software`, Doc No. CDSCO/MD/GD/MDSW/01/2026 | Official CDSCO guidance on scope, intended use, risk classification, QMS, technical documentation, licensing and post-market expectations under MDR-2017; listed by CDSCO on 21 July 2026 | **Primary source verified (text only)** — §2.1 |
| **Drugs and Cosmetics Act, 1940 / Rules, 1945** | Applies if any output could be characterised as a drug recommendation or as drug information subject to advertising controls | To verify |
| **Digital Personal Data Protection Act, 2023** | Applies to processing of digital personal data, including health data. Health data is not a separate "sensitive" category under DPDP as enacted, but the Act's obligations on consent, purpose limitation and security apply fully | To verify current rules status |
| **Drugs and Magic Remedies (Objectionable Advertisements) Act, 1954** | Constrains public claims about drugs and remedies; relevant to any patient-facing marketing | To verify |
| **Telemedicine Practice Guidelines (2020, as amended)** | Applies to registered medical practitioners practising telemedicine; relevant only if MediSaathi is positioned as enabling a teleconsultation | To verify applicability |

### 2.1 Verified primary source — CDSCO Medical Device Software guidance (listed 21 July 2026)

**Source record (retrieved and read 2026-12-28).**

| Field | Verified value |
|---|---|
| Title | Guidance Document on Medical Device Software |
| Document number | CDSCO/MD/GD/MDSW/01/2026 |
| Issuer | Central Drugs Standard Control Organization (Medical Devices & IVD Division), Ministry of Health and Family Welfare, Govt. of India |
| Issuing circular | F. No. MED-16028/2/2025-eoffice, dated 21 JUL 2026, subject "Guidance Document on Medical Device Software under MDR-2017 - Reg."; signed by Dr Rajeev Singh Raghuvanshi, Drugs Controller General (I); PDF page 1 (image-only; OCR-read) |
| Official listing | CDSCO Public Notices: "Guidance document on Medical Device Software under MDR-2017", release date **2026-Jul-21** |
| Official PDF URL | https://www.cdsco.gov.in/opencms/export/sites/CDSCO_WEB/Pdf-documents/Guidance-document-on-Medical-Device-Software-under-MDR-2017.pdf |
| Retrieval | HTTP 200 on 2026-12-28T12:21:33Z; 1,626,215 bytes; 92 PDF pages (the numbered guidance ends at "Page 62 of 62" and is followed by Annexure A) |
| Integrity | SHA-256 `1733B7A1F2F58A92B89A066D22678A3735B00518A3C6C66EA8BAB98553EBBFFE`; PDF metadata `/ModDate D:20260721073153Z` |
| Official listing page | https://www.cdsco.gov.in/opencms/opencms/en/Notifications/Public-Notices |

The issuing circular is PDF page 1. It is image-only with no embedded text
layer; local OCR recovered the file number, date, subject and signatory, and
the date is corroborated by the official Public Notices listing
(2026-Jul-21) and the PDF metadata. The cover page shows Doc No.
CDSCO/MD/GD/MDSW/01/2026; the numbered guidance follows to "Page 62 of 62" and
then Annexure A. No secondary commentary is relied on for these document
details.

**The document's own legal character.** The cover notice calls the guidance a
public-awareness document, not a substitute for the Drugs and Cosmetics Act,
1940, MDR-2017 and CDSCO guidelines/clarifications. §2.0 says it reflects
current practice under MDR-2017 and "should not be misconstrued as a new
regulatory control." That does not place the software outside MDR-2017: §1.0 and
§2.0 apply the guidance to software that attracts the medical-device definition
under MDR-2017.

**Scope, definitions and exclusions.**

- §1.0–§2.0, §4.9–§4.11 and §5.0 address software that is intended for a medical
  purpose and is either standalone or part of, drives, or influences a hardware
  medical device. Mobile apps, AI/ML-based software and cloud/network-based
  software that meet the definition are treated as medical device software
  (MDSW); IVD medical device software is included unless otherwise stated.
- §5.2 lists illustrative software outside MDR-2017: software with no medical
  purpose; manufacturing/quality-system software; servicing or cosmetic data
  tools; teaching-only software; software limited to data transfer, storage,
  archive, conversion, formatting, communication, simple search or compression;
  administrative hospital/clinical information systems; general-purpose
  communication; general wellness software without disease claims.
- §5.2 qualifies those exclusions: a hospital/clinical information system,
  laboratory information system or image management system that also performs a
  medical-purpose function (for example image analysis, quantification for
  clinical decisions, or real-time patient monitoring) may be a medical device;
  non-device functions within an MDSW system need justification of their impact
  on safety and effectiveness. A platform label such as "care coordination" or
  "workflow" is not a blanket exclusion.

**Intended-use and risk classification.**

- §6.0 expects an intended-use statement that makes the clinical role
  measurable: medical purpose, disease/condition, patient population, intended
  users, use environment, contraindications, inputs and outputs, workflow
  position, and platform.
- §7.0–§7.1 assigns Classes A–D under the First Schedule of MDR-2017; intended
  use is fundamental. Software that drives or influences a hardware medical
  device is in the same class as that hardware. For standalone MDSW, Table 2
  points to the following classes, subject to the First Schedule and CDSCO's
  confirmation:

| State of healthcare situation | Treatment or diagnosis | Drive clinical management | Inform clinical management |
|---|---|---|---|
| Critical | D | C | B |
| Serious | C | B | A |
| Non-serious | B | A | A |

- The guidance says the risk class is confirmed by CDSCO (CLA); a published
  classification list is dynamic; an unlisted MDSW may need a risk-class
  application; and where several rules apply, the strictest/higher
  classification applies. It also flags non-clinical use in a serious situation
  without specialist support as a possible critical-situation factor. **These
  are classification criteria, not a classification of MediSaathi.**

**QMS and technical documentation.**

- §9.0 expects a Quality Management System covering the organisation and the
  whole software lifecycle (design, development, planning, configuration,
  deployment, maintenance), aligned with IS/ISO 13485, IS/ISO 14971, IS/IEC
  62304 and IS/IEC 82304-1. It lists software architecture, SRS, SDS,
  source-code management, version control, release management, an SBOM,
  vulnerability monitoring, post-deployment performance monitoring, algorithm
  drift, cybersecurity, encryption in transit and at rest, access control,
  audit trails, and consent-driven use of health data consistent with the DPDP
  Act, 2023 and ABDM interoperability.
- §12.4.2 expects a device master/technical file describing the software and its
  versions, intended users/populations/environments, analysis method
  (rule-based/AI/ML), role in clinical decisions, inputs/outputs, autonomy,
  interoperability, cloud/network use, usability and human factors in Indian
  workflows, change management, SRS/SDS traceability, version history, and
  verification/validation evidence. Non-Indian model validation needs an
  applicability justification; AI datasets must disclose composition,
  demographic/geographic/clinical diversity, bias, generalisability and
  robustness for the intended Indian sub-populations, and distinguish
  real-world/public/synthetic data.
- §12.4.2(D) expects ISO 14971-style risk management, including hazard,
  severity/probability, cybersecurity, AI bias, misuse, mitigation and residual
  risk; an Algorithm Change Protocol (ACP), where applicable, addresses data
  management, performance monitoring, retraining, updates and rollback.

**Clinical evidence.**

- §4.3 defines clinical evidence as clinical data and a clinical evaluation
  report supporting the intended use. §12.4.2(H) expects evidence of scientific
  validity, technical/analytical performance and clinical performance,
  including evaluation in at-risk Indian populations, settings and operational
  environments; clinically significant performance differences across
  demographic, geographic, linguistic and healthcare-system contexts must be
  assessed and mitigated. Real-world evidence and post-market data may support
  the clinical evidence.

**Licensing and post-market obligations.**

- §3.0, §10.0–§12.4 describe portal-based test-licence and commercial
  manufacturing/import licensing routes whose licensing authority varies by
  class. The licence route for MediSaathi is not determined here.
- §12.5 requires licence conditions to be met and changes to be notified to the
  Licensing Authority: major changes need approval, minor changes need
  notification, and approved-ACP changes still require the applicable
  approval/notification. A PMS plan proportionate to risk class must cover
  complaints, adverse events, patch tracking, AI drift monitoring, cybersecurity
  monitoring and field corrective actions. The guidance also calls for continuous
  AI performance/bias/drift and hallucination monitoring, Indian real-world
  evidence, and reporting of suspected unexpected serious adverse events and any
  action taken, including product recalls, within 15 days of the event coming to
  the licence holder's notice.

**Readiness against the verified guidance (engineering evidence only — not a classification).**

| Guidance expectation | Current MediSaathi evidence (2026-12-28) | State |
|---|---|---|
| Clinically meaningful intended-use statement (§6.0) | Function inventory and preparation documents exist; no regulator-approved intended-use statement | Not established for filing |
| QMS over the lifecycle (§9.0) | `docs/regulatory/QUALITY_MANAGEMENT_PLAN.md` is a plan; no certified or audited QMS | Not in place |
| Risk management file and ACP (§12.4.2(D)) | Clinical hazard/change-control preparation documents exist; no approved regulatory risk-management report or operating ACP | Not established |
| Software lifecycle dossier, SRS/SDS traceability, versioning, SBOM and V&V (§9.0, §12.4.2(E)–(G)) | Tests, evaluation gate, CI, typecheck and build exist; no complete regulatory SRS/SDS traceability dossier or system-level validation against a regulator-approved intended use | Engineering controls exist; regulatory dossier not built |
| Cybersecurity and data-governance controls (§9.0, §12.4.2(E)) | Auth, tenant scoping, audit, rate limiting and role checks exist; encryption at rest, monitoring/alerting, tamper-evident audit and a full security audit remain open | Partial; not a certified cybersecurity programme |
| Clinical evidence and intended-population performance (§12.4.2(H)) | Repository tests and eval gate are synthetic/engineering evidence; T6 clinician-approved clinical rules = 0; no clinical investigation or intended-population clinical validation is evidenced in this repository | Not satisfied |
| Controlled clinical data inputs and provenance (§9.0, §12.4.2(H)) | DDInter and WHO AWaRe carry non-commercial restrictions; CredibleMeds requires a licence; other dataset rights remain unresolved (HRD-01..09) | Blocked on human/legal decisions |
| Post-market surveillance, vigilance and change notification (§12.5) | No licensed product and no operating PMS/vigilance process | Not applicable before licensing; not established |

**What this does and does not decide.** The guidance converts some previously
general preparation into a concrete yardstick for intended use, classification
criteria, lifecycle controls, technical documentation, clinical evidence,
AI/ML change control and post-market obligations. It does not classify
MediSaathi, does not confirm a licence route, does not make any dataset
commercially usable and does not establish clinical validation or regulatory
approval.

**The single most important open question.** Even with the guidance verified,
whether a deterministic interaction/contraindication/dose checker that is
*advisory to a prescriber* is a regulated device in India, or whether it sits
outside the device definition as a reference tool, remains unresolved. The
answer must be applied function by function by a qualified Indian regulatory
professional. This determines whether the product requires a licence before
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

The verified guidance does not resolve these hypotheses. In particular, the
§5.2 illustrative exclusion for software that merely transfers/stores/formats
data or supports administrative hospital functions is qualified by the §5.2
note that any additional medical-purpose function can make the system a
device. A function-by-function classification remains necessary; none is made
here.

---

## 4. What would have to be true before a lawful Indian clinical deployment

Ordered by dependency, not by effort.

1. **Device classification confirmed** by a qualified Indian regulatory
   professional, per function, citing the instrument and section, including the
   verified guidance §4.9/§4.11, the §5.2 qualification and the §7.1
   risk-class criteria where relevant.
2. **Licence route determined** — manufacturing licence under MDR 2017 if
   developed in India, or import licence if supplied from abroad. This
   determination has corporate-structure consequences (§5).
3. **QMS established** conforming to the applicable schedule of MDR 2017 (which
   is aligned with ISO 13485) and the lifecycle expectations in the verified
   guidance §9.0 (including IS/ISO 14971, IS/IEC 62304 and IS/IEC 82304-1). See
   `docs/regulatory/QUALITY_MANAGEMENT_PLAN.md`.
4. **Clinical evidence generated** sufficient for the classification and the
   guidance's scientific-validity and clinical-performance expectations
   (§12.4.2(H)) — see `docs/clinical/VALIDATION_MASTER_PLAN.md`. For a Class B/C
   device this is not optional; engineering test results alone are not clinical
   evidence.
5. **Data-licence blocker resolved.** The interaction corpus is CC BY-NC-SA and
   cannot be part of a controlled data supply for a commercial device. See
   `reports/global-platform/DATA_AND_LICENCE_AUDIT.md`.
6. **DPDP obligations met** — consent artefact, purpose limitation, breach
   notification, data-principal rights, and a lawful basis recorded per data
   category. See `docs/regulatory/PRIVACY_COMPLIANCE_MATRIX.md`.
7. **Post-market surveillance and vigilance** process operating, including
   adverse-event reporting to CDSCO for the licensed device and the PMS,
   change-notification and ACP expectations in guidance §12.5.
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
| Q-IN-1 | Under the verified CDSCO guidance §4.9/§4.11 and §5.2, which MediSaathi functions are medical-device software under MDR-2017 as amended? Cite the provision. | Determines whether a licence is required at all |
| Q-IN-2 | If yes, what risk class under the First Schedule and the guidance §7.1 standalone matrix (or a published risk-classification entry/predicate), and why? | Determines QMS depth and evidence burden |
| Q-IN-3 | Does patient-context-specific contraindication checking, multi-patient use or the clinical-decision role change the answer from Q-IN-1? | May split the product into regulated and unregulated parts |
| Q-IN-4 | Is generative "explain this finding" output regulated separately from the deterministic finding; if part of the same device, which AI/ML change, validation and PMS controls in §12.4.2(D)/(H) and §12.5 apply? | The copilot is the highest-uncertainty component |
| Q-IN-5 | What licence route applies to software developed in India but delivered as SaaS, including under the §12.4.2(A) note on MeitY-empanelled cloud hosting? | Corporate structure and cloud compliance |
| Q-IN-6 | Are there advertising-law constraints on stating measured sensitivity/specificity figures publicly? | Marketing claims |
| Q-IN-7 | For the class in Q-IN-2, what operating PMS, vigilance, ACP, adverse-event/recall and change-notification obligations in §12.5 apply? | Operating cost and process design |
| Q-IN-8 | Does the DPDP Act's current rules status require a consent manager, and does health data trigger any additional obligation? | Privacy architecture |
| Q-IN-9 | Can the administrative, data-transfer/storage and general-wellness parts of the platform be separated in intended use and architecture under the §5.2 qualifications, or does the combined system fall under MDR-2017? | Product boundary and claims |
| Q-IN-10 | For the boundary and class determined in Q-IN-1/Q-IN-2, what risk-management file, ACP, SRS/SDS traceability, usability, clinical evidence and labelling package will the Licensing Authority require, and which standards apply at filing? | Filing scope and evidence budget |

---

## 8. Status summary

| Item | State |
|---|---|
| Instruments identified | Yes — 6, listed §2 |
| Instruments verified against source | **Partially** — CDSCO MDSW guidance (Doc No. CDSCO/MD/GD/MDSW/01/2026) verified from the official PDF on 2026-12-28 and listed by CDSCO on 21 July 2026; statutory MDR-2017 text and other instruments not independently retrieved this pass |
| Function classification | **No** — hypotheses only, §3 |
| Licence route determined | **No** |
| QMS in place | **No** — plan only |
| Clinical evidence | **No** — plan only |
| Data licence clear | **No** — blocked on the interaction corpus |
| Lawful to deploy clinically in India today | **No** |

`REGULATORY_ASSESSMENT_PENDING`. `HUMAN_APPROVAL_REQUIRED`.
