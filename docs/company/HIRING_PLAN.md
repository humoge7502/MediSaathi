# Hiring Plan

**Document ID:** CO-006
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — **no role is filled, no offer has been made, no compensation has been agreed**
**Date:** 2026-12-26

> **Every role below is vacant.** No employee, contractor or advisor exists. No
> compensation figure is a commitment; each is a planning assumption to be tested
> against the market. No fictional candidate, profile or appointment appears in this
> document.

---

## 1. The three hires that gate everything

The company cannot progress past a certain point without three capabilities. Each
blocks something specific.

| # | Role | Blocks | Why it cannot be deferred |
|---|---|---|---|
| 1 | **Clinical Lead** | Signing any clinical rule; hospital clinical approval; the governance committee | No rule can be clinically approved. A hospital's clinical governance committee will ask who signed, and there is no answer |
| 2 | **Clinical Pharmacist** | Curating and quality-assuring the rule corpus | The corpus is engineering-assembled from published sources. Without a pharmacist authoring rules, it cannot become a governed asset |
| 3 | **Founding Engineer (backend)** | Closing the patient-safety gaps; the enterprise feature set | The founder cannot both build and sell |

**Order matters.** Clinical Lead first — because a clinical lead can advise on the
pharmacist hire, and because the regulatory conversation requires clinical
credibility.

---

## 2. Milestone-based hiring sequence

Hiring is tied to funding and to evidenced need, not to a headcount target.

| Phase | Trigger | Roles | Annual cost (₹) |
|---|---|---|---|
| **Phase 0 — Now** | Pre-funding | Founder only | — |
| **Phase 1 — Pre-seed close** | ₹2–4 cr raised | Clinical Lead (fractional), Clinical Pharmacist (fractional), Founding Engineer | 55–75 L |
| **Phase 2 — First paid customers** | 3+ paying customers | Second engineer; Regulatory/Quality (fractional) | 1.1–1.4 cr |
| **Phase 3 — Seed close** | ₹8–15 cr raised | Full-time clinical lead; 2 engineers; 1 enterprise AE; designer | 2.5–3.2 cr |
| **Phase 4 — Repeatable sales** | ₹1.5 cr+ ARR | Security/infra; second AE; customer success | 4.5–5.5 cr |
| **Phase 5 — Series A** | ₹30–60 cr raised | Quality manager; regulatory lead; sales team; support | 9–12 cr |

### 2.1 The fractional-first principle

At pre-seed, **fractional engagement buys the capability without the full salary**:

- A clinical lead at 2 days/week unblocks rule signing at ~₹18–24 L/year equivalent rather than ₹40–60 L full-time.
- A regulatory consultant on a project basis costs ₹5–15 L for the assessment versus a full-time hire at ₹25 L+.
- A quality consultant can build the QMS skeleton before a full-time Quality Lead is justified.

**This is the single most capital-efficient decision available at pre-seed**, and it is
also lower-risk: a fractional clinician who does not work out is a contract ending, not
a termination.

---

## 3. Role specifications

Each role records what to look for, what the first 90 days must produce, and how to
assess.

### 3.1 Clinical Lead

| Field | Detail |
|---|---|
| **Engagement** | Fractional (2 days/week) initially; full-time at seed |
| **Qualifications** | Licensed physician registered in the first market; experience in clinical informatics, pharmacology, or medical device safety; familiarity with ISO 14971 desirable |
| **Responsibilities** | Chair the Clinical Safety Committee; approve rules and thresholds; accept residual risk; own intended-use statements; clinical input to CAPA and incidents |
| **First 90 days** | (1) Review and sign the hazard analysis; (2) set the validation accuracy targets; (3) approve the population gate boundary and wording; (4) establish the committee and its cadence; (5) review the emergency-escalation wording |
| **Assessment** | Scenario interview: present three ambiguous prescriptions and assess the reasoning, not the answer. Ask them to critique the risk file — a good candidate finds the H-09 gap unprompted |
| **Red flags** | Willingness to sign rules without reviewing them; discomfort with written accountability; no experience of a regulated environment |
| **Compensation** | ₹18–24 L/year equivalent for 2 days/week (`BUSINESS ASSUMPTION`) |
| **Equity** | 0.5–1.5% over 4 years (`HUMAN_APPROVAL_REQUIRED` — requires professional review) |
| **Priority** | **1** |
| **Funding dependency** | Pre-seed |

### 3.2 Clinical Pharmacist

| Field | Detail |
|---|---|
| **Engagement** | Fractional (2–3 days/week) |
| **Qualifications** | Registered pharmacist with clinical practice experience; familiarity with interaction literature and severity classification |
| **Responsibilities** | Author and quality-assure clinical rules; curate the corpus; review severity mappings; support the validation studies as an annotator or adjudicator |
| **First 90 days** | (1) Audit a sample of the 9,660 interaction pairs against their sources; (2) document the corpus curation methodology; (3) establish the rule-authoring template with provenance fields; (4) flag any rule that cannot be sourced |
| **Assessment** | Give them 20 interaction pairs and ask which they would change and why. The reasoning reveals whether they can distinguish "different from my practice" from "clinically wrong" |
| **Compensation** | ₹12–18 L/year equivalent (`BUSINESS ASSUMPTION`) |
| **Equity** | 0.3–0.8% over 4 years (`HUMAN_APPROVAL_REQUIRED`) |
| **Priority** | **2** |
| **Funding dependency** | Pre-seed |

### 3.3 Founding Engineer (backend)

| Field | Detail |
|---|---|
| **Engagement** | Full-time |
| **Qualifications** | Strong Python and TypeScript; experience with FastAPI, Next.js, Prisma; testing discipline; interest in clinical correctness |
| **Responsibilities** | Close the population gate and coverage disclosure; enterprise features (organisation management, audit export); PostgreSQL migration; CI/CD and observability |
| **First 90 days** | (1) Ship the population gate with tests; (2) ship the corpus-coverage disclosure; (3) implement audit export; (4) establish the CI release gates |
| **Assessment** | A paid take-home on the existing codebase: implement one of the open security findings (SEC-005 or SEC-009) with tests. This tests capability *and* whether they respect the existing architectural laws |
| **Red flags** | Rewrites working code to suit personal preference; weakens a test to make it pass; does not read the existing documentation |
| **Compensation** | ₹18–30 L/year (`BUSINESS ASSUMPTION`) |
| **Equity** | 0.5–2.0% over 4 years (`HUMAN_APPROVAL_REQUIRED`) |
| **Priority** | **3** |
| **Funding dependency** | Pre-seed |

### 3.4 Regulatory / Quality (fractional)

| Field | Detail |
|---|---|
| **Engagement** | Project-based |
| **Qualifications** | Experience with CDSCO or MDR submissions; ISO 13485 lead auditor training desirable |
| **First 90 days** | (1) Deliver a written classification for each function; (2) cost the path to market; (3) draft the QMS skeleton |
| **Priority** | 2 (can run in parallel with clinical hiring) |
| **Funding dependency** | Pre-seed |

### 3.5 Enterprise Account Executive

| Field | Detail |
|---|---|
| **Engagement** | Full-time |
| **Qualifications** | Sold into Indian hospitals or health systems; understands clinical buyers; can run a 6-month cycle |
| **First 90 days** | (1) Convert 3 design partners to paid pilots; (2) build the first pipeline; (3) establish the procurement playbook in practice |
| **Priority** | 4 — **not before validated demand** |
| **Funding dependency** | Seed |

**Do not hire a salesperson before discovery is complete.** A seller with no validated
demand sells the wrong thing to the wrong buyer and reports back that the market is not
ready.

### 3.6 Additional roles (Phase 3+)

| Role | Trigger | Note |
|---|---|---|
| Frontend/product engineer | Design partners report workflow friction | The UI exists; this is refinement, not greenfield |
| Product designer | Before the enterprise tier | Accessibility and clinical UI density need specialist attention |
| Security/infrastructure | Before the first enterprise contract | Cannot answer a security questionnaire credibly without one |
| Customer success | 10+ customers | The renewal motion described in the sales playbook |
| Quality Manager | QMS certification preparation | Full-time once there is a QMS to manage |

---

## 4. Interview process

| Stage | Purpose | Who |
|---|---|---|
| 1. Screening call (30 min) | Motivation, availability, compensation expectation | Founder |
| 2. Role-specific assessment | Paid work sample on a real problem | Founder + relevant specialist |
| 3. Clinical/technical deep-dive (60 min) | Judgement under ambiguity | Founder + clinical advisor or senior engineer |
| 4. Values and accountability conversation | Will this person raise a safety concern against pressure? | Founder |
| 5. References (2, back-channel) | Verify the claims | Founder |

### 4.1 The question that predicts clinical judgement

> "Tell me about a time you were asked to ship something you thought was unsafe. What
> did you do?"

Listen for: whether they raised it, how, what happened, and whether they would do the
same again. A candidate who has never been in that position, or who shipped it quietly,
is the wrong hire for a clinical product regardless of technical skill.

### 4.2 The paid work sample

**Pay for it.** An unpaid multi-hour exercise filters for candidates who can afford to
work for free, which is a bias against exactly the people the company needs. A paid
half-day on a real open finding is both fairer and a better signal.

---

## 5. Evaluation rubric

Applied consistently to every candidate for every role.

| Dimension | Weight | What a 5 looks like |
|---|---|---|
| Domain competence | 30% | Can do the job on day one, or within a month |
| Judgement under ambiguity | 25% | Reasons well with incomplete information; knows what they do not know |
| Accountability | 20% | Owns outcomes; would raise a concern; documents decisions |
| Collaboration | 15% | Works with the existing architecture and team norms |
| Growth | 10% | Learns fast; accepts correction |

**Minimum bar: 4 on Accountability, regardless of other scores.** A brilliant engineer
who will not raise a safety concern is a liability in a clinical product.

---

## 6. Compensation philosophy

| Principle | Detail |
|---|---|
| Benchmark to the market, not to the founder's comfort | Underpaying produces turnover that costs more than the saving |
| Cash at or slightly below market; equity above | Preserves runway; aligns with the outcome |
| Transparent bands | Published internally once there are 3+ employees |
| No negotiation asymmetry | The same offer for the same role and level |
| ESOP with a real exercise window | A 90-day post-departure exercise window is standard but punitive at a startup; consider extending |
| Review twice yearly | — |

### 6.1 The equity guidance caveat

Every equity figure in this document is a **planning assumption requiring professional
review**. Indian ESOP taxation is complex and the treatment at grant, vest and exercise
differs materially from other jurisdictions. The scheme must be drafted by a company
secretary with tax counsel before any grant is made.

---

## 7. What is not in this plan

| Not planned | Why |
|---|---|
| A CTO hire | Founder holds the technical role; reconsider only if the founder cannot lead engineering |
| A large sales team before ₹1.5 cr ARR | Premature scaling destroys runway |
| Offshore engineering | Adds coordination cost before there is a coordination problem |
| A Chief Medical Officer full-time at pre-seed | Fractional is correct at this stage |
| Any role with a filled candidate | **No candidate exists** |

---

## 8. Status summary

| Role | Status | Priority | Funded |
|---|---|---|---|
| Founder / CEO | Assumed, unconfirmed | — | — |
| Clinical Lead | **Vacant** | 1 | No |
| Clinical Pharmacist | **Vacant** | 2 | No |
| Regulatory / Quality | **Vacant** | 2 | No |
| Founding Engineer | **Vacant** | 3 | No |
| Enterprise AE | **Vacant** | 4 | No |
| Security / Infra | **Vacant** | 5 | No |
| Designer, CS, Quality Mgr | **Vacant** | 6 | No |

**Zero roles filled. Zero offers made. Zero candidates identified.** The compensation
and equity figures are assumptions requiring market validation and professional
review.
