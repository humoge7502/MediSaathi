# Unresolved Decisions Register

**Report ID:** OPS-001
**Date:** 2026-12-26
**Status:** Live register

> **Purpose.** Decisions that were deliberately **not** made by the engineering
> function, because making them would exceed its authority or would guess at a
> matter affecting patient safety, legal compliance, spending or external
> representation. Each entry names what is blocked, who must decide, and what the
> options cost. Recorded here so a decision cannot be quietly defaulted later.

---

## How to read an entry

| Field | Meaning |
|---|---|
| **Blocks** | What cannot proceed until this is decided |
| **Authority** | The person or qualification that may decide it |
| **If deferred** | Cost of not deciding |
| **Recommendation** | The engineering function's view, explicitly advisory |

---

## UD-01 — Corpus licensing strategy

**Blocks:** Any paid deployment, any pilot that generates revenue, any investor
representation that the data asset is owned or licensable, ISO 13485 supplier
control.

**Authority:** Founder, with commercial/legal counsel. Not an engineering decision.

**Options and cost:**

| Option | Cost | Time | Risk |
|---|---|---|---|
| A — License the corpora commercially (DDInter, WHO AWaRe, CredibleMeds) | Unknown — no quote | 2–6 months | Rights holder may refuse |
| B — Replace with permissively licensed sources | Engineering rebuild + revalidation | 3–6 months | Coverage may drop sharply |
| C — License an established commercial DDI database | Significant annual fee | 1–3 months | Vendor lock-in; does not build an owned asset |
| D — Author the corpus in-house with pharmacist authorship | Highest | 12+ months | Requires the clinical team that does not exist |
| E — Restrict to non-commercial deployment | None | Immediate | Contradicts the business model |

**If deferred:** No lawful revenue is possible. Every financial projection in
`docs/fundraising/FIVE_YEAR_FINANCIAL_MODEL.md` remains contingent.

**Recommendation (advisory):** C short-term to reach market lawfully, D long-term to
build the asset a strategic acquirer pays a premium for. Pursue A in parallel for the
WHO AWaRe table specifically.

---

## UD-02 — Corporate structure and jurisdiction

**Blocks:** Incorporation, grants, invoicing, any equity round, and the regulatory
licence route (which depends on where the device is "manufactured").

**Authority:** Founder with a company secretary and tax counsel.

**Options:**

| Structure | Advantage | Disadvantage |
|---|---|---|
| India private limited only | Simplest, cheapest, fastest | Harder for international investors later |
| India operating co + Singapore holdco | Common for global SaaS; ASEAN access | Cost, complexity, FEMA compliance |
| India operating co + US holdco | US investor familiarity | Costliest; tax exposure on later flip |

**If deferred:** Nothing can be invoiced or granted. **A flip after the seed round is
materially more expensive than one done before incorporation** — this is the most
expensive decision in the register to defer.

**Recommendation (advisory):** Decide before incorporation, not after. If a global
company with international investors is the intent stated in the mission, the
structure should reflect that from day one.

---

## UD-03 — Regulatory classification

**Blocks:** Any clinical deployment, any customer contract in a regulated context, the
QMS scope, and the clinical evaluation design.

**Authority:** Regulatory professional per jurisdiction. Recorded per country in
`docs/regulatory/`.

**The specific unresolved question:** whether advisory interaction and
contraindication checking is a regulated device, and at what class. In the EU, MDR
Rule 11 turns on whether a missed finding could cause death or irreversible
deterioration — which points toward class III rather than the comforting IIa.

**If deferred:** The company cannot state what it is selling. Sales conversations
cannot be held honestly.

**Recommendation (advisory):** Obtain the Indian classification first (market 1), and
decide whether to scope the product to exclude the regulated function set if the
class proves high.

---

## UD-04 — Clinical leadership appointment

**Blocks:** Signing any rule, the clinical governance committee, hospital clinical
governance approval, and the first hire in the plan.

**Authority:** Founder.

**The constraint:** No clinical lead means no rule can be clinically approved, which
means the corpus remains engineering-authored. That is the single largest governance
gap and it is not fixable by documentation.

**If deferred:** Every safety rule stays unsigned. A hospital's clinical governance
committee will ask who approved the rules, and there is no answer.

**Recommendation (advisory):** Engage fractionally before full-time. A clinical lead
at 2 days/week unblocks signing at a fraction of the cost.

---

## UD-05 — Erasure versus audit integrity

**Blocks:** The deletion workflow, GDPR/DPDP/PDPA subject-rights compliance, and the
retention policy.

**Authority:** Founder with privacy counsel; the clinical governance function must
agree the retention schedule.

**The conflict:** An audit log that can be erased is not an audit log. Health-record
retention obligations in most jurisdictions *require* retention for years. A naive
cascading delete through `AuditLog` would destroy the evidential record the clinical
governance programme depends on — while erasure is a data-subject right.

**Options:**

| Option | Effect |
|---|---|
| Hard delete including audit | Complies with erasure; destroys audit integrity |
| Pseudonymise on erasure, retain the clinical event | Satisfies both, requires a schema change and a governance decision |
| Retain everything, refuse erasure | Non-compliant in every jurisdiction assessed |

**If deferred:** No deletion workflow can be built safely, so none is built.

**Recommendation (advisory):** Pseudonymisation on erasure. It is the only option
that satisfies both obligations, and it requires deciding *which* field is the
identifier before writing any code.

---

## UD-06 — Data residency

**Blocks:** Hosting choice, EU/UK/Singapore deployment, and the transfer-mechanism
analysis in each jurisdiction assessment.

**Authority:** Founder with privacy counsel per market.

**If deferred:** The platform cannot be deployed outside India without an unassessed
transfer.

**Recommendation (advisory):** Configure residency per tenant before the second
market, not after. Retrofitting residency into a single-region schema is expensive.

---

## UD-07 — Controller versus processor role

**Blocks:** The DPA template, the privacy notice, and every enterprise contract.

**Authority:** Privacy counsel.

**Why it is genuinely ambiguous:** In a hospital deployment the hospital is likely the
controller and the company the processor. In a direct-to-clinic SaaS model the company
may be a controller for some processing. The answer changes the contract, the notice,
and the obligations.

---

## UD-08 — Whether to build the governed rule registry before or after market entry

**Blocks:** Nothing technically — but it determines whether the company has a moat at
the point of fundraising.

**Authority:** Founder.

**The trade-off:** The rule registry (per-rule version, clinical signature, activation,
rollback, expiry) is Phase-4 work with no direct revenue. It is also the asset a
clinical-information acquirer would pay a strategic premium for, and the thing a
competitor cannot copy quickly.

**Recommendation (advisory):** Build it before the seed round, not after. It converts
the pitch from "we have an engine" to "we have a governed clinical asset", which is a
different valuation conversation.

---

## UD-09 — Population gate threshold and wording

**Blocks:** Closing hazard H-09 — the weakest control in the risk file.

**Authority:** Clinical lead (does not exist). Engineering can build the mechanism;
only a clinician may set the boundary and the wording.

**The gap:** Intended use excludes paediatric, pregnancy, renal and hepatic patients.
Nothing in the software enforces that exclusion. A clinician using the product on a
child receives a dose verdict computed against adult maxima, with no indication that
it does not apply.

**If deferred:** The product remains unsafe for a population it will certainly
encounter, with no warning.

**Recommendation (advisory):** Implement the gate mechanically now with a
conservative, over-inclusive boundary, and require clinical sign-off before it is
relaxed. A gate that refuses too much is safe; a gate that refuses too little is not.

---

## UD-10 — Investor approach timing

**Blocks:** The round.

**Authority:** Founder.

**The trade-off:** Approaching before incorporation, a clinical lead and discovery
evidence means pitching a plan with no clinical owner — and a pass is usually
permanent with that investor.

**Recommendation (advisory):** Do not approach until UD-02 and UD-04 are resolved and
at least 15 discovery interviews are complete.

---

## Summary

| ID | Decision | Authority | Cost of deferral |
|---|---|---|---|
| UD-01 | Corpus licence | Founder + counsel | **Existential** — no lawful revenue |
| UD-02 | Corporate structure | Founder + CS/tax | Compounds with time |
| UD-03 | Regulatory class | Regulatory professional | Cannot state what is sold |
| UD-04 | Clinical lead | Founder | No rule can be signed |
| UD-05 | Erasure vs audit | Privacy counsel | No deletion workflow possible |
| UD-06 | Data residency | Privacy counsel | Blocks non-India deployment |
| UD-07 | Controller/processor | Privacy counsel | No DPA possible |
| UD-08 | Rule registry timing | Founder | Weakens the raise |
| UD-09 | Population gate | Clinical lead | **Patient safety gap open** |
| UD-10 | Investor timing | Founder | Permanent pass risk |
