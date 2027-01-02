# Human Action Register

**Report ID:** OPS-002
**Date:** 2026-12-26
**Status:** Live register — every entry is `HUMAN_APPROVAL_REQUIRED`

> **Purpose.** Actions that cannot be performed by an AI agent or an engineering
> function, because they require a credential, a legal authority, qualified clinical
> judgement, institutional access, spending, or contact with a third party. Each entry
> names the exact action, the qualification needed, the blocker if it is not taken,
> and the next step. Nothing here was performed.

---

## 1. Existential actions — the company cannot proceed without these

### H-01 — Resolve the clinical corpus licence

| Field | Detail |
|---|---|
| **Action** | Obtain a commercial licence for the interaction corpus (CC BY-NC-SA 4.0), or authorise a replacement strategy |
| **Qualification needed** | Founder decision + commercial/legal counsel |
| **Blocks** | **Every revenue-generating use.** The NonCommercial term forbids the entire business model |
| **Cost of not doing it** | Zero lawful revenue. All financial modelling remains hypothetical |
| **Next action** | Request written quotes from the rights holders; brief counsel on the ShareAlike propagation question |
| **Where recorded** | `docs/data/DATA_LICENSING_REGISTER.md`, UD-01 |

### H-02 — Incorporate the company

| Field | Detail |
|---|---|
| **Action** | Incorporate the operating entity; obtain PAN, GST, bank account |
| **Qualification needed** | Company secretary / chartered accountant |
| **Blocks** | Invoicing, grants, any cheque, any contract, employment |
| **Cost of not doing it** | Cannot accept investment or revenue. Cannot apply for non-dilutive grants |
| **Next action** | Settle UD-02 (structure) first — a flip after the seed is materially more expensive |
| **Where recorded** | `docs/company/INCORPORATION_CHECKLIST.md`, UD-02 |

### H-03 — Obtain the regulatory classification

| Field | Detail |
|---|---|
| **Action** | Determine, per function, whether the software is a regulated device and at what class — starting with India |
| **Qualification needed** | Regulatory consultant with CDSCO filing experience |
| **Blocks** | Any clinical deployment; any honest statement of what is being sold |
| **Cost of not doing it** | The company cannot describe its own product's regulatory status |
| **Next action** | Engage a consultant; provide `docs/clinical/INTENDED_USE.md` and the India assessment as the brief |
| **Where recorded** | `docs/regulatory/INDIA_REGULATORY_ASSESSMENT.md`, UD-03 |

### H-04 — Appoint a clinical lead and a clinical pharmacist

| Field | Detail |
|---|---|
| **Action** | Engage a licensed clinician and a registered pharmacist, fractionally acceptable |
| **Qualification needed** | Physician registered in the first market; pharmacist with clinical practice experience |
| **Blocks** | Signing any clinical rule; the clinical governance committee; hospital clinical approval |
| **Cost of not doing it** | Every safety rule remains engineering-authored and unsigned. A hospital's clinical governance committee will ask who approved them |
| **Next action** | Draft a fractional engagement; two days a week unblocks signing |
| **Where recorded** | `docs/clinical/CLINICAL_GOVERNANCE.md`, UD-04 |

---

## 2. Safety actions — direct patient risk

### H-05 — Set the population gate boundary and wording

| Field | Detail |
|---|---|
| **Action** | Decide which patient characteristics trigger a refusal for dose and contraindication functions (paediatric, pregnancy, renal, hepatic), and approve the disclosed wording |
| **Qualification needed** | Clinical lead |
| **Blocks** | Closing hazard H-09 — the weakest control in the risk file |
| **Cost of not doing it** | A child receives a dose verdict computed against adult maxima, with no warning that it does not apply |
| **Next action** | Engineering can build the mechanism immediately with a conservative over-inclusive boundary; clinical sign-off is required before it is relaxed |
| **Where recorded** | `docs/clinical/CLINICAL_RISK_MANAGEMENT.md` H-09, UD-09 |

### H-06 — Approve the corpus-coverage disclosure

| Field | Detail |
|---|---|
| **Action** | Approve the interface wording that tells a user the corpus covers 583 molecules and that an out-of-corpus pair was not checked |
| **Qualification needed** | Clinical lead |
| **Blocks** | Closing hazard H-02's residual risk |
| **Cost of not doing it** | A user sees no warning and infers safety for a pair that was never examined |
| **Next action** | Draft wording; clinical review; ship behind the existing UI |
| **Where recorded** | `docs/clinical/SAFETY_ENGINE_SPECIFICATION.md` §9 |

### H-07 — Clinically review the emergency-escalation wording

| Field | Detail |
|---|---|
| **Action** | Review and approve what the copilot says when a user describes an acute situation |
| **Qualification needed** | Clinical lead |
| **Blocks** | Any patient-facing copilot deployment |
| **Cost of not doing it** | Emergency wording is an unreviewed clinical intervention |
| **Where recorded** | `docs/clinical/CLINICAL_GOVERNANCE.md` §6.2 |

### H-08 — Sign the residual risk file

| Field | Detail |
|---|---|
| **Action** | Accept or reject each residual risk in the ISO 14971 file |
| **Qualification needed** | Clinical lead |
| **Blocks** | The risk file is incomplete under ISO 14971 until signed |
| **Cost of not doing it** | No QMS can be certified on an unsigned risk file |
| **Where recorded** | `docs/clinical/CLINICAL_RISK_MANAGEMENT.md` §5 |

---

## 3. Legal and privacy actions

### H-09 — Decide the erasure-versus-audit resolution

| Field | Detail |
|---|---|
| **Action** | Approve the retention schedule and the pseudonymisation-on-erasure approach |
| **Qualification needed** | Privacy counsel + clinical governance |
| **Blocks** | Any deletion workflow; compliance with subject-rights obligations |
| **Where recorded** | UD-05 |

### H-10 — Determine controller/processor role and draft the DPA

| Field | Detail |
|---|---|
| **Action** | Determine the role per deployment model; draft a Data Processing Agreement |
| **Qualification needed** | Privacy counsel |
| **Blocks** | Every enterprise contract |
| **Where recorded** | UD-07 |

### H-11 — Conduct a DPIA before any EU/UK deployment

| Field | Detail |
|---|---|
| **Action** | Perform a Data Protection Impact Assessment |
| **Qualification needed** | DPO or privacy counsel |
| **Blocks** | EU and UK deployment |
| **Where recorded** | `docs/regulatory/PRIVACY_COMPLIANCE_MATRIX.md` P-06 |

### H-12 — Draft the MSA, DPA and insurance cover

| Field | Detail |
|---|---|
| **Action** | Have counsel draft the master services agreement and DPA; arrange product liability insurance |
| **Qualification needed** | Commercial counsel; insurance broker |
| **Blocks** | Any customer contract; most hospital procurement |
| **Where recorded** | `docs/business/ENTERPRISE_SALES_PLAYBOOK.md` §6 |

### H-13 — Confirm the IP position

| Field | Detail |
|---|---|
| **Action** | Confirm whether any patent material in `docs/patent/` has been filed; if not, decide whether to file |
| **Qualification needed** | Patent attorney |
| **Blocks** | Any representation of owned IP |
| **Cost of not doing it** | Representing an unfiled application as filed would be a misstatement to an investor |
| **Where recorded** | `docs/company/IP_OWNERSHIP_PLAN.md` |

### H-14 — Add the `NOTICE` file

| Field | Detail |
|---|---|
| **Action** | Approve the wording distinguishing MIT-licensed code from licence-encumbered data |
| **Qualification needed** | Counsel review of the wording; engineering can draft |
| **Blocks** | Nothing technically — but its absence creates a redistribution risk the repository itself causes |
| **Cost of not doing it** | A recipient reasonably concludes MIT covers the bundled data |
| **Note** | This is the **only** item in this register that is entirely within engineering control; it is listed because the wording needs legal approval |

---

## 4. Commercial actions requiring authorisation

### H-15 — Conduct customer discovery interviews

| Field | Detail |
|---|---|
| **Action** | Run 29 interviews per the discovery plan |
| **Qualification needed** | Founder (contacting third parties requires explicit authorisation) |
| **Blocks** | Any demand evidence; any pricing validation |
| **Where recorded** | `docs/business/CUSTOMER_DISCOVERY_PLAN.md` |

### H-16 — Approach investors

| Field | Detail |
|---|---|
| **Action** | Send outreach; hold meetings |
| **Qualification needed** | Founder |
| **Blocks** | The round |
| **Precondition** | Do not approach until H-02, H-04 and 15+ interviews are complete — a pass is usually permanent |
| **Where recorded** | `docs/fundraising/INVESTOR_TARGETING.md`, UD-10 |

### H-17 — Verify any specific investor before naming them

| Field | Detail |
|---|---|
| **Action** | Confirm fund thesis, cheque size, stage, sector, geography and application status from a current official source |
| **Qualification needed** | Founder or analyst with web access |
| **Blocks** | Naming any investor in any document |
| **Note** | Web retrieval failed during this session; **zero investors have been verified** |
| **Where recorded** | `docs/fundraising/INVESTOR_TARGETING.md` §6 |

### H-18 — Apply for non-dilutive grants

| Field | Detail |
|---|---|
| **Action** | Identify and apply to Indian health-tech and export-promotion grant programmes |
| **Qualification needed** | Founder, after incorporation |
| **Blocks** | Non-dilutive capital (strictly better than equity at this stage) |
| **Where recorded** | `docs/fundraising/INVESTOR_TARGETING.md` §2.1 |

---

## 5. Clinical validation actions

### H-19 — Obtain ethics and institutional approval

| Field | Detail |
|---|---|
| **Action** | Seek IRB/ethics committee approval and institutional sign-off for any study involving patient records |
| **Qualification needed** | Principal investigator; institution |
| **Blocks** | Studies A, B, C, D |
| **Note** | **No study may begin without this.** Running a study on identifiable records without approval is research misconduct independent of clinical risk |
| **Where recorded** | `docs/clinical/VALIDATION_MASTER_PLAN.md` §5.5 |

### H-20 — Source an independently annotated dataset

| Field | Detail |
|---|---|
| **Action** | Obtain or commission a dataset annotated by people independent of the engineering team and the corpus |
| **Qualification needed** | Clinical research organisation or academic partner |
| **Blocks** | Study A and B — without it the engine would be graded on its own data |
| **Where recorded** | `docs/clinical/VALIDATION_MASTER_PLAN.md` §1.1 |

### H-21 — Set the validation accuracy targets

| Field | Detail |
|---|---|
| **Action** | Set the required sensitivity, specificity and refusal-performance thresholds |
| **Qualification needed** | Clinical lead |
| **Note** | Targets are deliberately blank in the plan. Setting them before the reference standard exists invites picking a target the current engine already meets |
| **Where recorded** | `docs/clinical/VALIDATION_MASTER_PLAN.md` §2.3 |

---

## 6. Actions requiring credentials or external systems

### H-22 — Verify regulatory sources

| Field | Detail |
|---|---|
| **Action** | Open and confirm each cited instrument; record URL, access date, document version and section |
| **Qualification needed** | Anyone with web access, then regulatory review |
| **Blocks** | All five country assessments remain `PROVISIONAL` until this is done |
| **Note** | Web retrieval failed during this session (`HTTP 402`). No URL was verified and no version or access date was invented |
| **Where recorded** | `reports/global-platform/REGULATORY_RESEARCH_LOG.md` §1 |

### H-23 — Configure production secrets and infrastructure

| Field | Detail |
|---|---|
| **Action** | Provision hosting, secret management, TLS, backups |
| **Qualification needed** | DevOps with spending authority |
| **Blocks** | Any deployment |
| **Note** | Requires spending money, which the operating rules prohibit without explicit authorisation |
| **Where recorded** | `docs/regulatory/SECURITY_ARCHITECTURE.md` (control-evidence matrix) |

### H-24 — Run a penetration test and dependency scan

| Field | Detail |
|---|---|
| **Action** | Commission an external penetration test; run SAST/DAST/dependency scanning |
| **Qualification needed** | Security firm; or engineering with tooling access |
| **Blocks** | Security questionnaire answers; enterprise procurement |
| **Where recorded** | SEC-011 in `reports/global-platform/SECURITY_GAP_REGISTER.md` |

---

## 7. Summary by urgency

| Priority | Actions | Why |
|---|---|---|
| **1 — Existential, do first** | H-01, H-02, H-03, H-04 | Nothing commercial can proceed without these |
| **2 — Patient safety** | H-05, H-06, H-07, H-08 | Known gaps carrying direct risk |
| **3 — Legal foundation** | H-09 to H-14 | Required before any contract |
| **4 — Validation** | H-19, H-20, H-21 | Required before any efficacy claim |
| **5 — Commercial** | H-15 to H-18 | Required to raise or sell |
| **6 — Operational** | H-22, H-23, H-24 | Required to deploy |

### 7.1 The critical path

**H-02 (incorporate) → H-01 (licence) → H-03 (classification) → H-04 (clinical lead) → H-15 (discovery) → H-16 (investors).**

Each step depends on the one before it. Skipping ahead — approaching investors before
a clinical lead exists, or running a pilot before the licence is resolved — does not
accelerate the company; it creates an unrecoverable failure.

---

## 8. What was not done, and why

| Category | Count | Why |
|---|---|---|
| Actions performed | **0** | Each requires a credential, authority, spending or third-party contact |
| Actions documented | 24 | This register |
| Actions within engineering control | **1** (H-14, drafting only) | Everything else needs a human |

This is the honest shape of an autonomous engineering programme: it can build, test,
document and analyse without limit, and it cannot incorporate a company, sign a
licence, hire a clinician, or file a regulatory submission. Those are the founder's
next twenty-four steps.
