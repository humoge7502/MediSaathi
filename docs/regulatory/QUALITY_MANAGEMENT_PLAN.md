# Quality Management System — Implementation Plan

**Document ID:** REG-QMS-001
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` · `HUMAN_APPROVAL_REQUIRED`
**Date:** 2026-12-26
**Author:** founding engineering function

> **This document plans a QMS. There is no certified QMS.** MediSaathi holds no
> ISO 13485 certificate, no ISO 27001 certificate, no SOC 2 report, and no
> regulatory licence in any jurisdiction. Every "applicability" statement below
> is an engineering assessment of which standard *would* apply once the product's
> classification is determined — not a claim that it has been applied, audited, or
> certified.

---

## 1. Why a QMS is on the critical path

A QMS is not paperwork that follows a working product. For a regulated medical
device it is the **precondition** for placing the product on the market: a
notified body audits the QMS before it audits the product, and a technical file
is only coherent if it was produced *under* controlled procedures.

The practical consequence for this project: the period between "software that
works" and "software that may be sold" is measured in **months of QMS operation
with evidence**, not in weeks of document writing. A QMS becomes credible by
accumulating records — design reviews that happened, changes that were
controlled, CAPAs that were closed — and those records cannot be manufactured
retrospectively without falsifying them.

**Therefore the earliest useful action is to start generating the records now**,
at the scale the company currently operates, so that by the time a notified body
is engaged there is a genuine history rather than a retro-fitted binder.

---

## 2. Applicability assessment, per standard

Legend: **Applicable** = will be required if F-04..F-09 are classified as a
device · **Conditional** = depends on classification or market · **Optional** =
commercial preference · **Not applicable** = out of scope.

| Standard | What it governs | Applicability | Current state |
|---|---|---|---|
| **ISO 13485:2016** | QMS for medical device manufacturers | **Applicable** — required by every jurisdiction assessed | **Absent.** No quality manual, no procedures, no document control |
| **ISO 14971:2019** | Risk management for medical devices | **Applicable** — required alongside ISO 13485 | **Absent.** No hazard analysis, no risk file, no residual-risk evaluation |
| **IEC 62304:2006+A1** | Medical device software lifecycle | **Applicable** — any device containing software | **Partial in substance, absent in form.** The repository has real engineering discipline (branch isolation, regression gates, documented decisions) but no software safety classification, no SOUP register, no formal verification records |
| **IEC 62366-1:2015+A1** | Usability engineering | **Applicable** — clinical review UI is a safety-critical interface | **Absent.** No use specification, no formative or summative evaluation |
| **ISO 27001:2022** | Information security management | **Conditional** — not required to sell a device, but demanded by hospital procurement | **Absent.** Controls are partial (see security register) |
| **SOC 2 Type II** | Service organisation controls (US market) | **Optional / commercial** — required by many US enterprise buyers | **Absent.** No report; no observation period |
| **ISO 27799** | Health informatics security | **Optional** — supplements ISO 27001 for health data | **Absent** |
| **ISO 9001** | General quality management | **Not required** — subsumed by ISO 13485 | `NOT_APPLICABLE` |
| **IEC 82304-1** | Health software products (non-device) | **Conditional** — relevant if part of the product is deliberately scoped as non-device | **Absent** |
| **ISO/IEC 42001** | AI management system | **Conditional** — relevant to the copilot | **Absent** |

### 2.1 The one standard where the project is further along than it looks

IEC 62304 compliance is not achieved, but the repository already contains
several of its *substance* requirements in a form an auditor could recognise:

| 62304 requirement | What exists |
|---|---|
| Software development planning | `docs/BLUEPRINT.md`, `docs/MASTER_PLAN.md`, `docs/DECISIONS.md` |
| Configuration management | Git with an isolated working branch and focused commits |
| Problem resolution | `docs/TECH_DEBT.md`, `reports/global-platform/TECHNICAL_DEBT_REGISTER.md` |
| Verification | 518 API tests, 550 web tests, frozen evaluation suites, parity harness |
| Risk-based decisions recorded | `docs/DECISIONS.md` — ADR-style entries with rejected alternatives |
| Traceability (partial) | Requirement IDs in test names and audit findings |

**What is missing is the form:** a declared software safety class (A/B/C), a SOUP
(software of unknown provenance) register for every third-party dependency, and
verification records tied to a versioned software item. Those are additions, not
a rebuild — which is the cheapest possible starting position for 62304.

---

## 3. Document architecture to be established

A minimal but defensible ISO 13485 document set. Each row is a document that must
exist and be under version control before an audit.

| Tier | Document | Purpose | Exists? |
|---|---|---|---|
| 1 | Quality Manual | Scope, exclusions, process map, policy | **No** |
| 1 | Quality Policy | Signed management commitment | **No** |
| 2 | Document & Record Control Procedure | How documents are versioned, approved, obsoleted | **No** |
| 2 | Risk Management Procedure (ISO 14971) | How hazards are identified, evaluated, controlled | **No** |
| 2 | Design & Development Control Procedure | Design inputs → outputs → review → verification → validation | **No** |
| 2 | Change Control Procedure | How a change is assessed, approved, verified, released | **No** |
| 2 | CAPA Procedure | Corrective and preventive action lifecycle | **No** |
| 2 | Complaint Handling Procedure | Intake, triage, investigation, response | **No** |
| 2 | Adverse Event / Incident Reporting Procedure | Vigilance obligations per jurisdiction | **No** |
| 2 | Supplier & Purchased-Data Control | Qualification of data and service suppliers | **No** |
| 2 | Post-Market Surveillance Procedure | Ongoing performance monitoring | **No** |
| 3 | Software Development Plan (IEC 62304) | Lifecycle model, safety class, SOUP policy | **No** |
| 3 | Usability Engineering File (IEC 62366-1) | Use specification, evaluations | **No** |
| 3 | Product Risk File (ISO 14971) | Hazard analysis, risk matrix, controls, residual risk | **No** |
| 3 | Design History File | The assembled evidence for this device version | **No** |
| 3 | Clinical Evaluation Plan & Report | MDR Art. 61 / equivalent | **Plan only** — see `docs/clinical/VALIDATION_MASTER_PLAN.md` |
| 4 | Records | Reviews, approvals, test results, CAPAs, complaints | **Scattered** — tests exist but are not records in a controlled system |

---

## 4. Risk management plan (ISO 14971)

### 4.1 Method

1. **Intended use and reasonably foreseeable misuse** defined in
   `docs/clinical/INTENDED_USE.md`.
2. **Hazard identification** from: the function matrix (F-01…F-14), the failure
   modes already documented in the audit registers, and foreseeable user error.
3. **Risk estimation** on a 5×5 matrix of severity × probability, with severity
   anchored to patient harm, not to software defect.
4. **Risk control** by inherent safety, protective measure, or information for
   safety — in that order of preference.
5. **Residual risk evaluation** against benefit.
6. **Overall residual risk acceptability** decided by a qualified clinical
   reviewer, not by engineering.

### 4.2 Seed hazard list (engineering-derived, to be reviewed clinically)

These are drawn from defects already found in this repository. Each is a real
hazard that existed in shipped code, which is why they are credible as a starting
set rather than a hypothetical enumeration.

| ID | Hazard | Cause | Harm | Severity | Control implemented |
|---|---|---|---|---|---|
| H-01 | Wrong medicine identity accepted | Formulation/ingredient confusion, OCR error, brand ambiguity | Wrong drug screened, contraindication missed | High | Confidence gate + confirm queue; identity never auto-confirmed below threshold |
| H-02 | Interaction missed because a medicine was unresolvable | Molecule not in corpus | Prescriber sees no warning and infers safety | **Critical** | Explicit `UNKNOWN` state; missing data never rendered as negative finding |
| H-03 | Contraindication missed because context not declared | Patient context absent or unmapped | Contraindicated drug dispensed | High | Alias law maps declared context; missing context produces a visible gap, not silence |
| H-04 | Severity understated | Source severity mapping error | A major interaction presented as minor | High | Severity law test suite; severity cannot be downgraded by the model |
| H-05 | Safety finding silently suppressed | Exception in the safety plane | User believes screening ran when it did not | **Critical** | Plane is deterministic and zero-network; failure refuses rather than degrades |
| H-06 | Cross-tenant data exposure | Missing tenant predicate | Wrong patient's data shown | High | `scopeFor()` requires a principal; tenancy tests prove isolation |
| H-07 | Unauthenticated access to patient data | No enforcement of the credential substrate | Full record disclosure | **Critical** | `guard()` enforced on all patient-data routes (this session) |
| H-08 | Copilot invents a clinical fact | Ungrounded generation | Clinician acts on fabricated evidence | High | Retrieval-restricted answering with citations; scope refusal; injection tests |
| H-09 | Paediatric or renal patient treated as adult normal | No weight/renal input, but no visible limitation | Dose error | High | Intended-use limits restrict population; **UI disclosure required** |
| H-10 | Alert fatigue causes a real alert to be ignored | All findings rendered with equal urgency | Critical finding dismissed | Moderate–high | Severity banding; severity law prevents uniform red |

**H-09 is the weakest row** and the most likely to cause harm in real use: the
software does not compute a paediatric dose, but nothing in the current interface
tells a clinician that a paediatric patient is outside the validated population.
Mitigation must be a visible, blocking disclosure in the UI, not a line in a
document. Recorded as a clinical gap.

### 4.3 Risk acceptability criteria

Defined before evaluation, not after — otherwise the criteria drift to match the
result.

| Residual risk | Criterion |
|---|---|
| Critical severity | Not acceptable at any probability; must be designed out |
| High severity | Acceptable only with a protective measure **and** disclosed information for safety, and only with documented clinical sign-off |
| Moderate | Acceptable with controls; monitor in post-market surveillance |
| Low | Acceptable |

---

## 5. CAPA procedure

### 5.1 Trigger

A CAPA is opened for: any Critical or High severity defect found after release;
any complaint alleging patient harm; any safety-plane false negative discovered;
any audit finding of Major non-conformity; any security incident involving
patient data.

### 5.2 Lifecycle

| Stage | Required record | Owner |
|---|---|---|
| 1. Identification | CAPA ID, source (complaint/test/audit/incident), description | Quality |
| 2. Containment | Immediate action to prevent further harm; who was notified | Engineering + Clinical |
| 3. Root cause | Method used (5-Why, fault tree); the conclusion, not just the process | Engineering |
| 4. Corrective action | The change; linked commit and PR | Engineering |
| 5. Verification | The test that proves the fix; the frozen suite run | Engineering |
| 6. Preventive action | The systemic change (a gate, a lint rule, a test class) | Engineering |
| 7. Effectiveness check | Evidence the problem did not recur over a defined window | Quality |
| 8. Closure | Signed by Quality; linked to the risk file update | Quality |

**Worked example from this repository.** SEC-001 (no authentication) is a
ready-made CAPA: identification is the audit finding; containment is the
`MEDISAATHI_AUTH_DEV_OPEN` default-deny posture; root cause is that the credential
substrate was built without a consumer; corrective action is `auth-gate.ts`;
verification is `tsc` clean plus 550 web and 518 API tests; preventive action is
the exact-match public allowlist that makes adding a bypass a reviewable diff.
What is *missing* for CAPA closure is the signed record and the effectiveness
window — which is precisely the QMS gap.

---

## 6. Post-market surveillance plan

### 6.1 What is monitored

| Signal | Source | Threshold for action |
|---|---|---|
| Safety-plane false negatives reported by users | Complaint intake | Any single report |
| Confirm-queue rejection rate by medicine | Product telemetry | A medicine whose rejection rate exceeds 3× the corpus mean |
| Refusal rate (system declines to answer) | Product telemetry | Sustained rise indicates corpus or extraction drift |
| Copilot citation-verification failure rate | Evaluation harness | Any failure blocks the copilot release |
| Time-to-review in the confirm queue | Product telemetry | Rising trend indicates workload exceeding staffing |
| Security incidents | Monitoring | Any confirmed incident opens a CAPA |

### 6.2 Reporting obligations

Once classified as a device, serious incidents must be reported to the competent
authority within the statutory window (the EU framework uses 15 days for serious
incidents and 2 days where a threat to life exists; other jurisdictions differ
and must be confirmed per market). **No reporting process exists today**, and no
incident has ever been reported because no device has been placed on the market.

### 6.3 The honest limitation

Post-market surveillance is designed for a product in use. This product is not in
clinical use. The surveillance plan is therefore `DOCUMENTED_ONLY` — and it is
recorded here so that the first clinical deployment does not begin without it.

---

## 7. Change control

### 7.1 The classification that matters

Not every change needs the same rigour. The gate is whether the change can alter
a clinical output.

| Change class | Examples | Required control |
|---|---|---|
| **Class A — clinical** | Any rule added/changed/removed; any threshold change; severity mapping; identity matching logic; extraction model version | Full: risk re-assessment, clinical review, frozen evaluation run, release approval record |
| **Class B — clinical-adjacent** | Confirm-queue workflow, review UI, reconciliation UI, copilot retrieval scope | Design review, usability check, regression suite |
| **Class C — non-clinical** | Docs, logging, non-patient routes, build tooling | Peer review, CI pass |

### 7.2 The rule that must not be broken

A Class A change must never be merged on the basis that a benchmark improved. The
mission statement is explicit: *do not change a clinically meaningful threshold
merely to improve benchmark scores*. The frozen evaluation suite exists to detect
the opposite — a threshold change that improves the aggregate while harming a
subgroup.

### 7.3 Current state of change control

| Element | State |
|---|---|
| Change classification defined | **This document** |
| Frozen evaluation suite exists | **Yes** — `eval/regression_gate.py`, `eval/results/` |
| Release approval record | **No** — no signed release record exists |
| Clinical reviewer in the loop | **No** — no clinical reviewer has been appointed |
| Rollback procedure | **Partial** — git revert is available; no data-migration rollback tested |

---

## 8. Supplier and purchased-data control

This is the section the current business model collides with.

| Supplier class | Examples in use | Control required | Current state |
|---|---|---|---|
| Clinical reference data | DDInter 2.0, openFDA SPL, EMC SPC, WHO AWaRe | Licence review, controlled supply, change notification, version pinning | **Non-conforming** — the interaction corpus is CC BY-NC-SA, which forbids commercial use |
| Medicine catalogue | Jan Aushadhi PMBJP, MediSaathi DataPack | Terms recorded, redistribution right confirmed | **Unverified** — `sources.json` records `redistribution: "unverified"` |
| Model provider | External LLM for extraction/copilot | Data processing agreement, no-PHI-training commitment, residency | **Absent** |
| Infrastructure | Hosting, storage | Security assurance, DPA, residency | **Absent** — no vendor inventory |

**This is a QMS non-conformity, not merely a legal one.** ISO 13485 requires
control of purchased product, and a data corpus whose licence forbids the intended
use cannot be under control. The finding is recorded at
`reports/global-platform/DATA_AND_LICENCE_AUDIT.md` and blocks certification
independently of any commercial question.

---

## 9. Implementation sequence

Ordered so that each step produces a record the next step depends on.

| Phase | Deliverable | Dependency | Effort |
|---|---|---|---|
| 0 | Quality Manual + Quality Policy | Founder decision to pursue certification | 1 week |
| 1 | Document control + change control procedures | Phase 0 | 1 week |
| 2 | Risk management procedure + product risk file (ISO 14971) | Clinical reviewer appointed | 3–4 weeks |
| 3 | Software development plan incl. safety class + SOUP register (IEC 62304) | Phase 2 | 2–3 weeks |
| 4 | **Resolve the data-licence blocker** | Commercial/legal decision | External |
| 5 | Usability engineering file (IEC 62366-1) | Representative users available | 4–6 weeks |
| 6 | Complaint + CAPA + post-market procedures | Phase 1 | 2 weeks |
| 7 | Clinical evaluation plan | Regulatory classification determined | 4 weeks |
| 8 | Internal audit + management review | All above | 2 weeks |
| 9 | Notified body engagement | Classification + Phases 0–8 | External |

**Critical path.** Phase 4 (data licence) and the regulatory classification that
drives the clinical evaluation in Phase 7 are both **external dependencies that
cannot be scheduled by engineering**. Everything else can proceed in parallel.

---

## 10. What is explicitly not claimed

| Claim | Status |
|---|---|
| ISO 13485 certified | **No** |
| ISO 14971 risk file complete | **No** |
| IEC 62304 compliant | **No** — substance partial, form absent |
| IEC 62366-1 compliant | **No** |
| ISO 27001 certified | **No** |
| SOC 2 report obtained | **No** |
| Any device licence or registration | **No** |
| QMS operational | **No** — this is a plan |

Every row above is `DOCUMENTED_ONLY` or `BLOCKED`. Any external material that
states otherwise is inaccurate and must be corrected before it is shown to a
customer, investor, or regulator.
