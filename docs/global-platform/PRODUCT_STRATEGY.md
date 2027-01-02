# Product Strategy

**Document ID:** GP-005
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — strategy, not a commitment sheet. No customer has validated any of it.
**Date:** 2026-12-26

> **The strategic premise, stated before the plan.** MediSaathi sells a *documented
> check*, not intelligence. The product's value is that a professional can defend,
> afterwards, what was reviewed and what was found. Every prioritisation decision below
> follows from that, and where it does not, the document says so.

---

## 1. The four tiers and what each is actually for

| Tier | What it is | Primary buyer | Strategic role |
|---|---|---|---|
| **Clinical** | Professional review workflow: identity, screening, reconciliation, queue, audit | Hospital / clinic | Proves the workflow; generates the evidence |
| **Intelligence API** | Metered identity, screening, reconciliation endpoints | Health-tech vendor | **The distribution strategy** |
| **Enterprise** | Org management, multi-facility, entitlements, audit export | Hospital network | The contract value |
| **Research** | Governed evaluation environment, dataset registry, annotation provenance | Pharma, CRO, academic | The evidence engine; the moat input |

### 1.1 The counter-intuitive priority

Conventional thinking ranks Clinical first. This document ranks the **API tier as
strategically more important**, for two reasons:

1. **The clinical tier will be commoditised.** An EMR vendor can bundle a screening
   feature at zero marginal price. When that happens, a standalone clinical product
   loses on distribution, not on quality.
2. **The API tier is the only channel that scales without a sales team.** One
   integration reaches that vendor's entire customer base.

**The clinical tier is still built first**, because it generates the evidence and the
reference customers that make the API credible. The priority is about where the
long-term value sits, not about build order.

---

## 2. The strategic bet, stated plainly

> **That hospitals will pay for defensible process more readily than for better
> detection.**

This is the central hypothesis and it is **untested**. If it is wrong — if buyers
evaluate only detection accuracy — then the company is competing on corpus
completeness against incumbents with decades of curated content, and loses.

The bet is falsifiable in the discovery interviews (`CUSTOMER_DISCOVERY_PLAN.md` P-3):
if buyers dismiss the audit trail as unimportant and ask only about accuracy, the
strategy is wrong and the roadmap should change.

**No interview has been conducted.** The bet is currently pure assumption.

---

## 3. What the product must never become

| Never | Why |
|---|---|
| A prescribing system | Out of intended use; creates device liability of a different order |
| A diagnostic system | Same, more so |
| An autonomous dose adjuster | Violates the central safety law |
| A consumer symptom checker | No revenue model; a direct patient-safety surface |
| A "AI doctor" chat product | The accuracy question cannot be answered, and patients cannot evaluate the answer |
| A better corpus than an incumbent | Unwinnable on their terms |

### 3.1 The feature that will be requested and must be refused

**"Can it just suggest the dose?"** A clinician will ask, because it saves time. The
answer is no, and the reason is that a dose suggestion converts the product from
advisory software into a prescribing aid with a materially higher regulatory class and
a materially harder evidence requirement. It is also the single most likely route to
patient harm in the product's design space.

---

## 4. Prioritisation framework

Every candidate feature is scored on four axes. The framework exists so that
prioritisation is not decided by whoever is most persuasive in a given week.

| Axis | Question | Weight |
|---|---|---|
| **Safety** | Does it close a hazard, or open one? | **Highest — can veto** |
| **Evidence** | Does it make clinical performance measurable? | High |
| **Distribution** | Does it reach more users per unit of effort? | High |
| **Revenue** | Does it convert to a contract? | Medium |

### 4.1 The veto rule

**A feature that opens a hazard cannot be prioritised above one that closes one**,
regardless of revenue. This is why the population gate and the coverage disclosure
outrank every commercial feature in the current roadmap despite having no direct
revenue.

### 4.2 Current prioritisation, applying the framework

| Rank | Item | Axis | Why this rank |
|---|---|---|---|
| 1 | **Population gate (H-09)** | Safety | A child receives an adult dose verdict with no warning |
| 2 | **Corpus coverage disclosure (H-02)** | Safety | Out-of-corpus pairs are silently unexamined |
| 3 | **Corpus licence resolution** | Existence | Nothing can be sold without it |
| 4 | **Rule registry** | Evidence + moat | The asset a premium buyer wants |
| 5 | **Audit export + integrity** | Revenue | Enterprise requirement; breach scoping |
| 6 | **PostgreSQL migration** | Distribution | Blocks enterprise deployment |
| 7 | **API hardening** (keys, quotas, webhooks) | Distribution | Unlocks the API tier |
| 8 | **Shared rate limiting** | Safety (availability) | Multi-instance breaks the current control |
| 9 | Everything else | — | — |

**Items 1, 2, 3 and 8 are not features.** They are the difference between a product
that is safe to deploy and one that is not. Ranking them above new capability is
correct and will feel slow.

---

## 5. What "done" looks like for the clinical tier

A product definition, so scope does not creep.

| Capability | Required | State |
|---|---|---|
| Prescription ingestion (text) | Yes | Implemented |
| Prescription ingestion (image/PDF/OCR) | Yes | Partial |
| Identity resolution with explicit unknown states | Yes | Implemented |
| Confirm queue with human resolution | Yes | Implemented |
| Safety screening (interaction, contraindication, dose, duplicate, QT) | Yes | Implemented |
| Reconciliation (9 discrepancy classes) | Yes | Implemented |
| Audit trail of review decisions | Yes | Partial — no export, no integrity chain |
| Population gate | **Yes — safety** | **Absent** |
| Coverage disclosure | **Yes — safety** | **Absent** |
| Organisation analytics | Yes | Partial |
| Accessibility (WCAG 2.2 AA) | Yes | Partial |
| Multilingual UI | Yes (India) | Partial |
| **Handwriting recognition** | **No — out of scope until validated** | Absent |

### 5.1 The two rows that block a clinical launch

The population gate and the coverage disclosure. Neither is a feature a customer will
ask for; both are things a clinical governance committee would require if they knew to
ask. Shipping without them means shipping a product whose failure mode is invisible to
its user.

---

## 6. Anti-scope: what is deliberately not being built

Recorded because absence is a decision that must survive feature pressure.

| Not built | Reason |
|---|---|
| Weight-based dosing | No weight input; would change the device classification |
| Renal/hepatic adjustment | No eGFR/CrCl input; no hepatic context model |
| Pregnancy/lactation rules | No pregnancy context in the condition set |
| Cumulative dose tracking | No time-series dose model |
| Route-specific rules | Corpus has no route dimension on interaction rules |
| Modified-release rules | No release-characteristic field on the rule side |
| Handwriting OCR in the validated path | Never validated; presenting it as reliable would be a safety claim |
| Autonomous anything | Policy |

### 6.1 Why anti-scope matters more here than usual

Every capability added above expands the intended-use population, which changes the
regulatory classification and the evidence requirement. **Scope discipline is a
regulatory strategy**, not merely a delivery discipline. The `INTENDED_USE.md` matrix
and this list must stay consistent.

---

## 7. Product risks

| Risk | Likelihood | Consequence | Mitigation |
|---|---|---|---|
| Buyers do not value the audit trail | Medium | Central bet fails | Discovery P-3 |
| Flag volume is intolerable | **Medium–high** | Users stop reading | Measure it; tune before selling |
| EMR bundling commoditises clinical tier | **High** | Price collapse | API tier |
| Corpus licence unattainable | Medium | No product | In-house authorship path |
| Regulatory class III | Medium | Cost/timeline multiply | Narrow the intended use |
| A safety incident in a pilot | Low | Existential | Population gate; governance; disclosure |

---

## 8. Status summary

| Element | State |
|---|---|
| Strategy defined | Yes |
| Central hypothesis tested | **No** — zero interviews |
| Tier priority decided | Yes — API strategically first, Clinical built first |
| Prioritisation framework | Defined |
| Current top priority | Population gate (safety) |
| Clinical launch blockers | 2 safety gaps + corpus licence + regulatory class |
| Anti-scope recorded | Yes |
