# Clinical Governance

**Document ID:** CLIN-002
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` · `HUMAN_APPROVAL_REQUIRED`
**Date:** 2026-12-26
**Author:** founding engineering function

> **There is no clinical governance function in operation.** No clinician has been
> appointed, no clinical reviewer has signed a rule, and no clinical committee has
> met. This document specifies the governance that *must exist* before the product
> touches a patient, and records honestly which parts of it do not exist yet.

---

## 1. The principle the governance exists to protect

The architecture's central claim is:

> **The model reads. Validated rules decide. Qualified professionals review.**

That sentence distributes authority in a specific way, and each clause fails in a
specific way if governance is absent:

| Clause | Who holds authority | Failure mode without governance |
|---|---|---|
| *The model reads* | No one — extraction is a candidate generator, never an authority | An extraction model's confidence is mistaken for clinical certainty |
| *Validated rules decide* | A clinical reviewer who signed the rule | A rule enters production because an engineer thought it looked right |
| *Qualified professionals review* | A licensed professional in the workflow | "Human in the loop" becomes a click that rubber-stamps |

**The third clause is the one most often lost in practice.** A review screen that
a pharmacist clicks through in two seconds is not human oversight; it is
liability transfer. Governance must therefore specify not only *that* a human
reviews, but what information they must see to review meaningfully, and what
evidence exists that they did.

---

## 2. Roles required

None of these roles is filled. Each is a prerequisite for the function beside it.

| Role | Responsibility | Qualification required | Filled? |
|---|---|---|---|
| **Chief Medical Officer / Clinical Lead** | Owns clinical safety; signs intended use; chairs the clinical safety committee; final authority on residual risk acceptance | Licensed physician, registered in the first market; experience in clinical informatics or medical device safety | **No** |
| **Clinical Pharmacist (rule owner)** | Authors and signs each interaction, contraindication and dose rule; owns the corpus content decisions | Registered pharmacist with clinical practice experience; familiarity with the source literature | **No** |
| **Clinical Safety Officer** | Runs the hazard log, CAPA clinical input, post-market signal triage | Clinical qualification + formal risk-management training (ISO 14971) | **No** |
| **Regulatory Affairs Lead** | Classification, submissions, vigilance reporting | Regulatory qualification + jurisdiction experience | **No** |
| **Quality Lead** | QMS operation, internal audit, document control | ISO 13485 lead auditor training | **No** |
| **Data Protection Officer** | Privacy programme, DPIA, subject rights | Privacy qualification (CIPP/E or jurisdiction equivalent) | **No** |

**The minimum viable appointment before any clinical use** is one clinical lead
*and* one clinical pharmacist. A single clinician cannot both author a rule and
independently approve it; separation of author and approver is a governance
requirement, not a preference.

---

## 3. Decision rights

Who may decide what. Written now so that the answer does not get negotiated under
commercial pressure later.

| Decision | Authority | Consultation required | Cannot be delegated to |
|---|---|---|---|
| Approve a new clinical rule | Clinical Pharmacist (author) **+** Clinical Lead (approver) | — | Engineering; a model; a benchmark result |
| Change a clinically meaningful threshold | Clinical Lead | Clinical Pharmacist; Regulatory if classification affected | Engineering alone |
| Accept residual risk | Clinical Lead | Quality | Engineering |
| Disable a safety rule in production | Clinical Lead | Must be logged; must have an expiry | Any automated process |
| Approve intended-use change | Clinical Lead **+** Regulatory | Quality | Product |
| Release a Class A clinical change | Clinical Lead **+** Quality | — | CI passing |
| Declare a serious incident | Clinical Safety Officer | Clinical Lead; Regulatory | Engineering |
| Alter the medication corpus | Clinical Pharmacist | — | Automated ingestion |

### 3.1 The rule that protects the product from itself

**A safety rule may never be weakened to make a benchmark pass.** The frozen
evaluation suite exists to detect the opposite pattern: a change that improves an
aggregate metric while degrading a subgroup. Any proposed rule change must be
evaluated against the frozen set *and* against a subgroup breakdown; a change
that improves the mean while worsening a clinically important subgroup is
rejected regardless of the headline number.

---

## 4. Clinical safety committee

### 4.1 Composition (proposed)

- Clinical Lead (chair)
- Clinical Pharmacist
- Clinical Safety Officer
- Regulatory Affairs Lead
- Engineering representative (non-voting on clinical matters)
- Quality Lead (secretary)

### 4.2 Standing agenda

1. Open hazards from the risk file with changed status
2. Rule changes proposed or approved since last meeting
3. Post-market signals and complaint trends
4. Open CAPAs with clinical impact
5. Upcoming releases with clinical content
6. Any deviation from the frozen evaluation baseline

### 4.3 Cadence

Monthly during development; fortnightly for the first three months after any
clinical deployment; quarterly thereafter, with ad-hoc meetings for any Critical
severity event.

**Current state: the committee does not exist. No meeting has been held.**

---

## 5. The human review requirement, made concrete

The confirm queue is where an identity becomes established. Governance must
specify what "review" means, because the feature can be trivially reduced to a
click.

### 5.1 What the reviewer must see

Before accepting a candidate identity, the interface must present:

1. The **raw text** the identity was derived from, with the field highlighted.
2. Every **candidate** that survived, not just the top one.
3. The **confidence** and what it is based on (deterministic match vs model claim).
4. The **formulation, strength and route** as separate facts, never merged into a
   single string — the specification is explicit that these are not interchangeable.
5. The **consequence of getting it wrong** — which safety rules are keyed to this
   molecule, so the reviewer knows what the decision affects.

### 5.2 What the system must record

Every decision records: reviewer identity, timestamp, the candidates presented,
the candidate selected (or rejection), any free-text reason, and the rule set
version in force at that moment. This is the immutable decision history the
specification requires, and it is what makes oversight auditable rather than
assumed.

### 5.3 What the system must refuse

- It must not present a single "best guess" with a confirm button and no
  alternatives.
- It must not pre-select a candidate.
- It must not permit acceptance when candidates are clinically non-equivalent
  (different molecule) without an explicit acknowledgement.
- It must not allow a downstream plan to start while a review is pending.

### 5.4 Current implementation state

| Requirement | State |
|---|---|
| Raw text + candidates shown | Implemented — confirm queue carries per-field candidates |
| Confidence displayed | Implemented |
| Formulation/strength/route kept separate | Implemented in the identity model |
| Consequence display (which rules key on this molecule) | **Absent** |
| Reviewer identity recorded | **Partial** — `Principal` exists now; queue records actor |
| Immutable decision history | **Partial** — `QueueTransition` rows exist; no integrity chain |
| Pending review blocks downstream | Implemented — `assertPlanAllowed` refuses while the queue is unresolved |
| Reviewer appointed and trained | **Absent** — no reviewer exists |

---

## 6. Escalation and emergency behaviour

### 6.1 What must never happen

The system must never reassure. A missing context, an unresolvable medicine, or a
corpus gap must produce an explicit gap, never a clean result. This is the
"missing data is not a negative finding" hard rule, and it is the single most
important behaviour to test.

### 6.2 Emergency behaviour

If a user describes an acute situation, the correct behaviour is to stop
answering and direct them to emergency services. That behaviour must be **designed
and reviewed by qualified professionals**, because the wording of an emergency
directive is itself a clinical intervention.

**Current state:** the copilot refuses out-of-scope questions and grounds answers
in citations, but the emergency-escalation wording has **not** been reviewed by a
clinician. It is `HUMAN_APPROVAL_REQUIRED` before any patient-facing deployment.

### 6.3 Scope of refusal

The copilot must refuse: requests for a diagnosis, a prescription, a dose change,
a stopping decision, an interpretation of a test result, and any question whose
retrieval quality falls below threshold. Refusal is a designed success state, not
an error.

---

## 7. Training and competence

| Audience | Training required before access | Current state |
|---|---|---|
| Clinical reviewer (pharmacist) | System operation, the identity model, the severity law, the limits of the corpus, the escalation path | **Absent** |
| Prescriber (viewer) | What the findings mean and do not mean; the population limits | **Absent** |
| Administrator | Tenancy, roles, audit export | **Absent** |
| Engineer | Clinical change control, frozen evaluation discipline | **Partial** — encoded in the repo's own rules, not in a training record |
| Support | What may and may not be said to a clinician about a finding | **Absent** |

Competence records are an ISO 13485 requirement. None exist.

---

## 8. Honest status summary

| Governance element | Exists | Operates |
|---|---|---|
| Roles defined | Yes — this document | **No** |
| Roles filled | **No** | — |
| Decision rights defined | Yes | **No** |
| Committee constituted | **No** | — |
| Review requirement specified | Yes | Partially implemented in code |
| Reviewer appointed and trained | **No** | — |
| Emergency behaviour reviewed clinically | **No** | — |
| Training programme | **No** | — |
| Incident escalation path | **No** | — |

**The clinical governance function is specified and not operating.** The product
must not be used on a real patient until every "No" above becomes a "Yes" with a
record behind it.
