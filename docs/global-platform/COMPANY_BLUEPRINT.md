# Company Blueprint

**Document ID:** GP-008
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — `HUMAN_APPROVAL_REQUIRED`. **No company is incorporated, no contract exists, no customer exists.**
**Date:** 2026-12-26

> **What this document is.** The complete operating blueprint for the company this
> repository would become: what it sells, to whom, structured how, governed by whom,
> funded from where, and gated on what. It is the index that ties the other sixty-odd
> documents together. Everything here is a plan; nothing here has been executed.

---

## 1. The company in one paragraph

MediSaathi builds medication-safety infrastructure for hospitals and health-tech
vendors. It converts a prescription into confirmed medication identities, screens them
against a versioned rule corpus, and records who reviewed what — so that a professional
can defend, afterwards, exactly what was checked and what was found. The architectural
law is *the model reads, validated rules decide, qualified professionals review*. The
business is enterprise SaaS plus a metered intelligence API.

**Regional today:** none. **Customers:** zero. **Revenue:** zero. **Company:** not
incorporated. **Licence to sell the clinical content:** not held.

---

## 2. What the company sells

| Tier | Buyer | Unit | State |
|---|---|---|---|
| **MediSaathi Clinical** | Hospital, clinic | Per pharmacist / prescriber seat | Product exists; not sellable |
| **MediSaathi Intelligence API** | Health-tech vendor, EMR | Platform fee + metered calls | Endpoints exist; no key lifecycle |
| **MediSaathi Enterprise** | Hospital network | Annual contract | Multi-facility absent |
| **MediSaathi Research** | Pharma, CRO, academic | Annual licence | Evaluation infra partial |

## 3. Who buys, in order

1. Multi-specialty clinics (India) — fastest decision
2. Mid-sized hospitals (India) — the reference logo
3. Pharmacy networks (India) — repeatable per branch
4. Healthcare software vendors — API, fastest integration
5. Hospital networks — largest contracts, slowest
6. EMR/EHR providers — strategic, often build rather than buy
7. International — gated on regulatory position

Full personas and the objection matrix: `docs/business/ICP_AND_BUYER_PERSONAS.md`.

---

## 4. The four things that must be true for this company to exist

Every other plan in this repository is downstream of these four. None is satisfied.

| # | Requirement | Owner | Cost of not resolving |
|---|---|---|---|
| 1 | **A commercially licensable corpus** | Founder + counsel | **No lawful revenue at any price.** The interaction corpus is CC BY-NC-SA |
| 2 | **A regulatory classification** | Regulatory consultant | Cannot state what is being sold, in any market |
| 3 | **A clinical lead** | Founder | No rule can be clinically signed; no hospital committee will approve |
| 4 | **An incorporated entity** | Company secretary | Cannot invoice, receive funding, contract, hire, or apply for a grant |

**These are the four items on the critical path in
`reports/global-platform/HUMAN_ACTION_REGISTER.md`, and no amount of engineering
substitutes for any of them.**

---

## 5. Organisational design

| Function | Headcount now | First hire | Why that order |
|---|---|---|---|
| Clinical safety | 0 | Clinical Lead (fractional) | Blocks everything clinical |
| Corpus curation | 0 | Clinical Pharmacist (fractional) | Turns the corpus into a governed asset |
| Engineering | Founder | Founding Engineer | Closes the safety gaps |
| Regulatory / quality | 0 | Consultant (project) | Cheap, fast, unblocks the classification |
| Commercial | Founder | AE at seed, not before | No validated demand yet |
| Security / infrastructure | 0 | At first enterprise contract | Cannot answer a questionnaire without one |

Full specifications, 90-day outcomes, rubrics and compensation assumptions:
`docs/company/HIRING_PLAN.md`.

### 5.1 The governance bodies that must exist before patient data

| Body | Authority | State |
|---|---|---|
| Board | Strategy, reserved matters | Not constituted |
| **Clinical Safety Committee** | Approve rules; accept residual risk; **suspend a clinical function unilaterally** | Not constituted |
| Audit / Risk Committee | Financial controls, risk register | Not constituted |
| Information Security Committee | Security posture, incidents | Not constituted |

**The Clinical Safety Committee's ability to stop is deliberately easier than the
board's ability to start** (`docs/company/GOVERNANCE_CHARTER.md` §4.3).

---

## 6. Capital plan

| Round | Timing | Amount | What it buys |
|---|---|---|---|
| **Pre-seed** | Now | **₹2–4 cr** | Corpus licence, regulatory classification, clinical lead, discovery |
| Seed | Month 18–24 | ₹8–15 cr | Sales team, QMS certification, second market |
| Series A | Month 36–48 | ₹30–60 cr | Scale, multi-market, corpus ownership |

**The pre-seed is not for growth.** It buys the resolution of the two unknowns that
make the company unfundable. Detail: `docs/fundraising/USE_OF_FUNDS.md`.

### 6.1 Founder ownership path

| Milestone | Founder % |
|---|---|
| Incorporation (post-ESOP) | 90.0% |
| After pre-seed | 67.5% |
| After seed | 50.6% |
| After Series A | 35.4% |
| After Series B | 25.8% |
| **Target at liquidity** | **20–25%** |

**Achievable, with disciplined ~20% dilution per round.** Every 5 points of ownership is
worth roughly ₹100 crore of required exit value.

### 6.2 What the ₹100 crore objective actually requires

| Founder ownership | Required equity value |
|---|---|
| 25% | ₹400 cr |
| 20% | ₹500 cr |

At a 5–8× revenue multiple that is ₹50–100 crore ARR, or a strategic premium on a
smaller base. **The base-case model projects ₹33.7 crore revenue at year 5**, so this is
a year 7–10 outcome, not a year 5 one. Detail:
`docs/fundraising/FOUNDER_WEALTH_MODEL.md`.

---

## 7. The strategy, and its central untested bet

> **Hospitals will pay for defensible process more readily than for better detection.**

If true, the moat is the audit trail and the governed rule registry. If false, the
company competes on corpus completeness against incumbents with decades of curated
content, and loses.

**Falsifiable in one discovery experiment** (`CUSTOMER_DISCOVERY_PLAN.md` P-3): show five
real screening outputs and watch which ones the buyer dismisses. **Zero interviews have
been conducted.**

---

## 8. What must never be claimed

| Prohibited | Reality |
|---|---|
| "Clinically validated" | No study; 0 of 38 registered claims independently validated |
| Any accuracy figure | None measured |
| "HIPAA / GDPR / DPDP compliant" | 4 of 32 privacy obligations met |
| "ISO 13485 / 27001 / SOC 2 certified" | No audit performed |
| "ABDM integrated" | No registration, no sandbox, no authorisation |
| "Customers" / "pilots" / "revenue" | Zero of each |
| "CE marked / FDA cleared / CDSCO approved" | No submission |
| "Patent pending" without a filing number | Status requires legal review |
| "Proprietary medication database" | The corpus is licensed and NonCommercial |

**The authority is `docs/clinical/CLINICAL_EVIDENCE_REGISTER.md`.** A claim not in that
register is not supported.

---

## 9. The document map

| Question | Document |
|---|---|
| What does the product do? | `docs/clinical/SAFETY_ENGINE_SPECIFICATION.md`, `INTENDED_USE.md` |
| How is it built? | `docs/global-platform/TECHNICAL_ARCHITECTURE.md` |
| What is the security position? | `docs/global-platform/SECURITY_ARCHITECTURE.md` |
| What is the privacy position? | `docs/global-platform/PRIVACY_ARCHITECTURE.md`, `docs/regulatory/PRIVACY_COMPLIANCE_MATRIX.md` |
| Is it a regulated device? | `docs/regulatory/*_ASSESSMENT.md` (five markets) |
| What evidence exists? | `docs/clinical/CLINICAL_EVIDENCE_REGISTER.md` |
| What could go wrong? | `docs/clinical/CLINICAL_RISK_MANAGEMENT.md` |
| Who decides? | `docs/company/GOVERNANCE_CHARTER.md`, `BOARD_GOVERNANCE.md` |
| What must a human do? | `reports/global-platform/HUMAN_ACTION_REGISTER.md` |
| What is undecided? | `reports/global-platform/UNRESOLVED_DECISIONS.md` |
| What does it cost to run? | `docs/fundraising/FIVE_YEAR_FINANCIAL_MODEL.md` |
| Who buys and how? | `docs/business/*` |
| What is broken? | `reports/global-platform/*_REGISTER.md` |

---

## 10. Honest assessment of the company's position

### 10.1 What is genuinely strong

1. **A working, tested, deterministic engine** — 1,068 tests, no I/O in the decision path, regression-testable in a way a probabilistic system is not.
2. **Evidence discipline above the norm for the stage** — a claims register that marks 12 of 38 claims as unsupported, a risk file that names its own weakest control, a licence register that documents a blocker against the company's own business model.
3. **Security architecture with a real boundary** — authentication enforced by default, tenant isolation via a required argument rather than convention.
4. **A complete blueprint** — 60+ documents covering clinical, regulatory, commercial, financial, corporate.

### 10.2 What is genuinely weak

1. **No licence to sell.** The binding constraint, and not an engineering problem.
2. **No regulatory classification.** Cannot state what the product is.
3. **No customer, no interview, no demand evidence.** The strategy rests on an untested bet.
4. **No clinical validation.** No number can be quoted.
5. **No owned data asset.** The corpus is licensed; the rule registry does not exist.
6. **Two patient-safety gaps remain open** — the population gate and the coverage disclosure.
7. **No company.** Not incorporated, no clinical lead, no second director.

### 10.3 The characterisation that is both accurate and uncomfortable

**A well-documented technical and clinical foundation with no corporate or commercial
existence.** The documents are excellent; the company does not exist.

That is a starting position with real assets and a real critical path. It is not a
company yet, and describing it as one would be the first false claim in a repository
built to avoid them.

---

## 11. The next twelve months, if the founder executes the critical path

| Month | Action | Evidence it worked |
|---|---|---|
| 1 | Incorporate; appoint clinical lead; request corpus quotes | Entity exists; advisor engaged; quotes in hand |
| 2 | Regulatory consultant engaged; discovery begins | Classification brief delivered; 8 interviews |
| 3 | Corpus decision made; population gate shipped | Licence path chosen; H-09 closed |
| 4 | 20 interviews complete; decision rules applied | Pain validated or invalidated |
| 5 | Design partners recruited | 3 written evaluation agreements |
| 6 | Pre-seed closed | ₹2–4 crore in the bank |
| 7–9 | Coverage disclosure; rule registry started; audit export | H-02 closed; registry schema live |
| 10–12 | Regulatory classification obtained; first paid pilot | Written classification; first revenue |

**Every row depends on a human action, and none can be completed by an agent.** That is
the honest shape of the next twelve months.
