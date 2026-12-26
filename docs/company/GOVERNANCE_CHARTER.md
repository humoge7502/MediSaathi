# Governance Charter

**Document ID:** CO-004
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` · `HUMAN_APPROVAL_REQUIRED` — **no company exists; no governance body has been constituted**
**Date:** 2026-12-26

> **This charter governs nothing yet.** There is no board, no committee, and no
> shareholder. It is written before incorporation so that the governance structure is
> a design decision rather than an accretion, and because a healthcare company that
> proposes to handle patient data should be able to describe, in advance, who is
> accountable for what.

---

## 1. Why a healthcare company needs this earlier than a normal startup

A software company can defer governance until it has revenue. A company whose product
could contribute to a medication error cannot, for three reasons:

1. **Clinical accountability must exist before the first clinical use.** If nobody is
   named as accountable for clinical safety, the answer to "who approved this rule"
   is "nobody", which is disqualifying in any procurement review.
2. **The regulated pathway requires it.** ISO 13485 requires a management
   representative and a quality policy signed by top management. Those are governance
   artefacts.
3. **Investors in healthcare ask earlier.** A generalist seed investor asks about
   growth. A healthcare investor asks who owns clinical safety, and expects a name.

---

## 2. Bodies and their authority

| Body | Composition | Authority | Constituted? |
|---|---|---|---|
| **Shareholders** | Founder(s); investors after a round | Reserved matters (§4); appointment of directors | **No** |
| **Board of Directors** | Founder + at least one independent once funded | Strategy, appointment of officers, reserved matters | **No** |
| **Clinical Safety Committee** | Clinical lead (chair), clinical pharmacist, safety officer, regulatory | Approve rules; accept residual risk; declare incidents | **No** |
| **Audit / Risk Committee** | Independent director (chair) once funded | Financial controls, risk register, internal audit | **No** |
| **Information Security Committee** | CTO, security lead, DPO | Security posture, incident response, certifications | **No** |

### 2.1 The separation that matters most

**The Clinical Safety Committee must not report to the CEO alone.** If a commercial
pressure — a launch date, a customer commitment — can override a clinical objection,
the governance is decorative. The committee should report to the board, with a
standing right to escalate directly.

This is the single most important structural decision in this charter, and it is
easiest to get right at incorporation when there is no pressure to compromise it.

---

## 3. Officers and accountability

| Role | Accountable for | Filled? |
|---|---|---|
| **Chief Executive Officer** | Strategy, capital, commercial, overall delivery | Founder (unconfirmed) |
| **Chief Medical Officer / Clinical Lead** | Clinical safety, rule approval, residual risk acceptance | **No** |
| **Chief Technology Officer** | Architecture, security, engineering quality | Founder (unconfirmed) |
| **Quality Lead / Management Representative** | QMS, internal audit, CAPA, document control | **No** |
| **Data Protection Officer** | Privacy programme, DPIA, data-subject rights | **No** |
| **Regulatory Affairs Lead** | Classification, submissions, vigilance | **No** |

### 3.1 The two roles that cannot be combined

**Clinical Lead and CEO must be different people once the company has a product in
clinical use.** A CEO who is also the clinical approver has an unresolvable conflict
when a launch deadline meets a safety concern. Before that point, a founder may hold
both — but the charter should record that the combination is transitional.

**Quality Lead and CTO must be different people.** The person who builds must not be
the only person who audits.

---

## 4. Reserved matters

Decisions that cannot be taken by management alone. Split by who must consent.

### 4.1 Shareholder reserved matters

| Matter | Threshold |
|---|---|
| Sale of the company, merger, or listing | Specified majority (typically 75%) |
| Change to the constitutional documents | Special resolution |
| Creation of a new share class | Special resolution |
| Increase in authorised capital | Special resolution |
| Winding up | Special resolution |
| Change of business to something outside the objects clause | Special resolution |

### 4.2 Board reserved matters

| Matter | Why reserved |
|---|---|
| Annual budget and any deviation above a threshold | Prevents unilateral spending |
| Hiring or dismissing a C-level officer | Most consequential decisions a company makes |
| Raising capital, or any instrument convertible into equity | Dilution |
| Acquisition or disposal of a business or material asset | Existential |
| Entering a regulated market | Creates legal obligations |
| **Changing a clinical rule, threshold, or severity mapping** | **Safety-critical** |
| Approving the release of a clinical function | See §5 |
| Data-processing agreements and subprocessor approval | Privacy obligation |
| Incurring debt above a threshold | Financial risk |
| Related-party transactions | Conflict of interest |

### 4.3 Matters reserved to the Clinical Safety Committee

| Matter | Authority |
|---|---|
| Approving a new clinical rule | Committee |
| Approving a change to a clinically meaningful threshold | Committee, with documented rationale |
| Accepting residual risk after controls | Committee, minuted |
| Declaring a serious incident | Chair, with immediate board notification |
| Suspending a clinical function | Chair, with immediate effect and board notification within 24 hours |
| Approving the corpus for a new market | Committee + regulatory |

**Note the asymmetry:** the Clinical Safety Committee can *suspend* a clinical
function unilaterally, but cannot *launch* one without the board. The ability to stop
is deliberately easier than the ability to start.

---

## 5. Release approval

A release that changes clinical behaviour requires more than a passing build.

| Release class | Approval required |
|---|---|
| Non-clinical change (docs, logging, UI copy) | Engineering lead |
| Clinical-adjacent (review workflow, reporting) | Engineering lead + Clinical Lead |
| **Clinical (rule, threshold, severity, matching)** | **Engineering lead + Clinical Lead + Quality Lead**, with the frozen evaluation suite result attached |
| Regulatory-affecting (intended use, output format) | Above + Regulatory |

**A green CI build is not release approval.** It proves the code compiles and existing
tests pass. It says nothing about whether a rule change is clinically correct, which is
the judgement the committee exists to make.

---

## 6. Conflict of interest and related-party transactions

| Policy | Requirement |
|---|---|
| Declaration | Every director and officer declares interests annually and on change |
| Related-party transactions | Board approval with the interested party recused |
| Founder transactions | Any transaction between the company and a founder-owned entity requires independent director approval |
| Gifts and hospitality | Threshold and register |
| Outside interests | Directors disclose other directorships and competing interests |
| **Clinical conflicts** | A clinician with a financial interest in a supplier whose data is used must declare it and recuse from corpus decisions |

### 6.1 The clinical conflict that is easy to miss

If a clinical advisor also consults for a commercial drug database vendor, their
recommendation on corpus sourcing is conflicted. This must be declared and managed,
not because anyone is dishonest but because the appearance matters to a regulator.

---

## 7. Financial controls

| Control | Requirement | Exists? |
|---|---|---|
| Bank mandate | Two signatories above a threshold | **No** |
| Budget approval | Annual budget approved by the board | **No** |
| Purchase approval | Thresholds by amount and by role | **No** |
| Expense policy | What is reimbursable, with receipts | **No** |
| Payroll controls | Segregation of preparation and approval | **No** |
| Statutory audit | Annual, by an appointed auditor | **No** |
| Related-party register | Maintained | **No** |
| Whistleblowing channel | Independent of management | **No** |

**Segregation of duties is impossible in a one-person company**, and that is a
recognised control gap that must be disclosed rather than pretended away. It becomes
resolvable at the first hire with finance responsibility.

---

## 8. Whistleblowing and incident escalation

| Element | Requirement |
|---|---|
| Channel | A route to a board member that bypasses management |
| Anonymity | Protected |
| Non-retaliation | Explicit policy |
| **Clinical concerns** | Any staff member may raise a clinical safety concern directly to the Clinical Safety Committee chair |
| Recording | All reports logged, with outcome |

### 8.1 The clinical escalation right

Any employee or contractor who believes a clinical function is unsafe must be able to
stop its release without going through their manager. This is the organisational
equivalent of the fail-closed design principle in the software: the safe action is
the easy one.

---

## 9. Information security governance

| Requirement | Detail | Exists? |
|---|---|---|
| Security policy | Board-approved | **No** |
| Risk assessment | Annual | **No** |
| Access reviews | Quarterly | **No** |
| Incident response plan | Documented and tested | **No** |
| Business continuity | Documented and tested | **No** |
| Vendor risk assessment | Before onboarding any processor | **No** |
| Certification roadmap | ISO 27001 / SOC 2 timing | **No** — not started |

---

## 10. Data governance

| Requirement | Detail | Exists? |
|---|---|---|
| Data classification | Public / internal / confidential / patient | **No** |
| Ownership | Who owns each dataset | **No** — and the corpus is licensed, not owned |
| Retention schedule | Per category | **No** |
| Access policy | Role-based, reviewed | Partial — roles defined, review absent |
| Residency policy | Per market | **No** |
| Processor register | Every external processor | **No** |
| DPIA process | Before new processing | **No** |

---

## 11. What must be true before the first patient data

| Requirement | State |
|---|---|
| Company incorporated | **No** |
| Clinical Lead appointed | **No** |
| Clinical Safety Committee constituted | **No** |
| Charted reserved matters adopted | **No** |
| Whistleblowing channel available | **No** |
| Incident process operating | **No** |
| Retention and access policy | **No** |
| Security policy approved | **No** |

**The governance charter is written and not adopted.** Every row above is a
precondition for the first patient record, and none is satisfied.
