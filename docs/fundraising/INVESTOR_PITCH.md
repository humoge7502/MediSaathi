# Investor Pitch Narrative

**Document ID:** FIN-008
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — narrative for a pitch deck; no deck has been built, no meeting held
**Date:** 2026-12-26

> **This is the script, not the deck.** Each section is a slide's content with its
> evidence grade attached. A slide whose content is not supported here must not be
> added to a deck. The narrative deliberately leads with what is unresolved, because
> a health-tech investor will find it in diligence and the credibility gained by
> disclosing first is worth more than the momentary advantage of hiding.

---

## 1. Title

**MediSaathi — medication safety infrastructure for Indian healthcare**

One line: *The model reads. Validated rules decide. Qualified professionals review.*

`[PROPOSED FUTURE CAPABILITY — not incorporated, not selling, not validated]`

---

## 2. The problem

**Medication errors are a leading cause of avoidable harm in hospital care.**

`[GENERAL CLINICAL KNOWLEDGE — no company-specific evidence]`

In most Indian hospitals the safeguard is a pharmacist reading a prescription. There
is no consistent record of what was checked, by whom, or what was found.

`[BUSINESS ASSUMPTION — zero interviews conducted]`

### The insight that reframes it

The purchase driver is not the missed interaction. It is the **absent record** when
an accreditation reviewer or a legal claim asks what happened. Hospitals buy
defensible process more readily than they buy intelligence.

`[BUSINESS ASSUMPTION — untested]`

---

## 3. The product

A deterministic safety engine, with two service tiers and one clinical law.

| What it does | Evidence |
|---|---|
| Resolves brand → ingredient → strength → formulation → route, kept as distinct facts | `IMPLEMENTED_AND_TESTED` |
| Screens 9,660 interaction pairs | `IMPLEMENTED_AND_TESTED` |
| Screens 1,267 contraindication rules over 43 condition codes | `IMPLEMENTED_AND_TESTED` |
| Checks daily maxima for 305 molecules | `IMPLEMENTED_AND_TESTED` |
| Detects 9 classes of reconciliation discrepancy | `IMPLEMENTED_AND_TESTED` |
| Requires human resolution before a plan can start | `IMPLEMENTED_AND_TESTED` |
| Refuses rather than guesses on ambiguous identity | `IMPLEMENTED_AND_TESTED` |
| Reports a missing context as a gap, never as a clean result | `IMPLEMENTED_AND_TESTED` |

**1,068 automated tests passing.** `tsc --noEmit` clean.

### The architectural claim that matters

The safety plane performs **no I/O and makes no model call**. Given the same
prescription and corpus version it produces the same findings. This is what makes it
regression-testable, and what lets it serve during an identity-provider outage.

A probabilistic engine cannot be validated. That is not a performance argument; it is
the reason a hospital's clinical governance committee can approve this and cannot
approve a black box.

---

## 4. What does not exist — stated on the slide

This section would normally be omitted. It is included because it is the pitch.

| Not present | Consequence |
|---|---|
| Clinical validation | No accuracy figure can be quoted |
| Regulatory classification | Cannot state what is being sold in any market |
| Commercially licensable corpus | **Cannot lawfully sell today at any price** |
| Customer, pilot, or LOI | Zero demand evidence |
| Clinical lead | No rule can be clinically signed |
| Incorporation | Cannot invoice or receive a grant |

**Every one of these is fixable. None is fixed.** The round is scoped to fixing the
two that are existential.

---

## 5. The ask and what it buys

**₹2–4 crore pre-seed, 24 months.**

| Allocation | Amount | Resolves |
|---|---|---|
| Corpus licence | ₹18 L | *Can the company legally operate?* |
| Regulatory + QMS | ₹35 L | *What is being sold, and where?* |
| Clinical lead + pharmacist (fractional) | ₹40 L | *Who signs the rules?* |
| Engineering | ₹60 L | Two patient-safety gaps closed |
| Legal, incorporation, IP | ₹15 L | Ability to contract |
| Discovery (29 interviews) | ₹12 L | *Will anyone pay?* |
| Founder | ₹24 L | Full-time |
| Contingency + reserve | ₹96 L | The licence will cost more than estimated |

### The milestone that unlocks the seed

Not revenue. **A signed corpus licence and a written regulatory classification.**
With both, the company can describe a lawful business and the seed is fundable on a
plan. Without either, no amount of product progress helps.

---

## 6. Market

`[BUSINESS ASSUMPTION — no market sizing has been verified]`

India has a large and growing private hospital sector, a fragmented health-tech
vendor ecosystem building for it, and increasing accreditation pressure on medication
management. All three are plausible demand drivers.

**No TAM figure is presented**, because any number would be constructed rather than
sourced, and a constructed TAM in a healthcare deck is the fastest way to lose a
sophisticated investor.

---

## 7. Competition and moat

| Competitor class | Their advantage | Our position |
|---|---|---|
| Commercial drug databases | Comprehensive licensed corpora; regulatory acceptance | No corpus licence yet |
| Hospital information systems | Distribution and workflow ownership | Better safety plane, no distribution |
| Digital-health startups | Funding and speed | Deterministic architecture, honest evidence base |
| Free reference apps | Ubiquity | Structured output and audit trail |

### The honest moat answer

**There is no moat today.** The candidate moats are:

1. A **governed rule registry** — versioned, clinically signed, auditable. A
   competitor can copy a feature; copying a signed rule history takes years.
2. **Evidence infrastructure** — frozen evaluation, annotation provenance, measured
   performance.
3. **The audit trail as a product.**

None is complete. Building them is both the correctness programme and the
exit-value programme.

---

## 8. Team

`[HUMAN ACTION REQUIRED]`

One founder. No clinical lead, no CTO beyond the founder, no employees.

**The first hire is a clinical lead**, because without one no rule can be signed and
no hospital's clinical governance committee will approve a purchase. This is stated
on the slide rather than softened, because an investor will discover it in the first
diligence call.

---

## 9. Financials

From `docs/fundraising/FIVE_YEAR_FINANCIAL_MODEL.md`, presented as a scenario, never
as a forecast.

| | Y1 | Y3 | Y5 |
|---|---|---|---|
| Revenue | ₹39 L | ₹6.8 cr | ₹33.7 cr |
| EBITDA | (₹80 L) | ₹44 L | ₹10.8 cr |
| Customers | 4 | 90 | 453 |

**Every figure is an assumption.** The model's dominant sensitivity is the corpus
licence cost, which is unquoted.

---

## 10. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Corpus not licensable at viable cost | Existential | In-house authorship path (12–18 months) |
| Regulatory class III | Severe | Scope the product to exclude the regulated set |
| No demand at any price | Existential | 29 discovery interviews before further build |
| Cannot recruit a clinical lead | Severe | Fractional engagement first |
| Safety incident | Existential | Governance, disclosure, incident process |

**The deck shows this table.** A pitch that lists no existential risks reads as
either naive or dishonest.

---

## 11. The closing slide

> We have a working engine and a rigorous evidence base.
>
> We do not have a licence to sell, a regulatory classification, a clinical lead, or
> a customer.
>
> This round buys the first two. The other two follow.
>
> If that is the kind of company you fund at this stage, we should talk.

---

## 12. Slides that must never be built

- An accuracy slide. No figure exists.
- A customer logo slide. There are no customers.
- A "clinical advisory board" slide. There is no board.
- A regulatory timeline implying a submission is underway. None is.
- A TAM slide with a constructed number.
- Any slide implying investor interest, partnership, or LOI.

**If a deck version contains any of these, it is not this company's deck.**
