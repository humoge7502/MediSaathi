# Pricing Hypotheses

**Document ID:** BIZ-002
**Version:** 1.0
**Status:** `BUSINESS ASSUMPTION` — **no price has been quoted to any customer**
**Date:** 2026-12-26

> **These are hypotheses, not prices.** Nothing here has been tested against a
> buyer. No customer has seen a number. Per the operating rules, this document
> deliberately does not present fake published prices — it presents the range of
> prices to be *tested*, the logic behind each, and the experiment that would
> confirm or kill it.

---

## 1. Why pricing cannot be finalised yet

Three unknowns dominate, and each could move the answer by an order of magnitude:

1. **Corpus licensing cost is unknown.** A commercial DDI database licence could
   be ₹5 lakh or ₹50 lakh a year. At the lower figure the model works at almost
   any price; at the upper figure it does not work at Indian hospital price points
   at all.
2. **Flag volume is unmeasured.** If the engine flags 40% of prescriptions, the
   buyer experiences it as noise and will not pay a premium. If it flags 8%, it
   saves real time. No study has measured this (Study B, not run).
3. **Willingness to pay is entirely untested.** Indian hospital software budgets
   are real but allocated to HIS/EMR first.

**Consequence:** pricing is an experiment, not a decision. This document defines
the experiments.

---

## 2. Value anchors

| Anchor | Value | Implication |
|---|---|---|
| Cost of a pharmacist hour (India, mid-sized hospital) | ₹300–600 | If the tool saves 2 h/day across 5 pharmacists, monthly value ≈ ₹90k–1.8L |
| Cost of one prevented ADE (literature estimate) | Highly variable; often cited ₹50k–5L | A single prevented event can justify a year of a small contract |
| Price of a commercial DDI database license | Unknown; **must be quoted** | Sets the floor on viable pricing |
| Price of competing clinical decision support | ₹500–2,500 per seat/month (assumption) | Anchors the ceiling |
| Hospital HIS per-bed software spend | Low hundreds of rupees per bed/month | Explains why per-seat, not per-bed, is the right unit |

### 2.1 The pricing unit decision

**Per-seat, not per-bed and not per-screening.** Reasons:

- Per-bed ties revenue to hospital size, not to usage of the safety function, and
  invites the "we'll turn it on for one ward" negotiation.
- Per-screening-call punishes the buyer for using the product more, which is the
  opposite of the clinical goal. It also creates a perverse incentive to under-use.
- Per-seat aligns with how hospitals already budget pharmacist headcount.

**Exception: the API tier is metered**, because there the buyer's usage genuinely
tracks their own revenue, and a platform fee plus overage is the norm they expect.

---

## 3. Tier structure (hypothesis)

| Tier | Target | Assumed price | What is included |
|---|---|---|---|
| **Clinic** | Single-site clinic | ₹1,500/pharmacist seat/month; ₹500/prescriber seat/month | Screening, identity resolution, confirm queue, basic reporting |
| **Hospital** | Mid-sized hospital | ₹2,500/pharmacist seat/month; ₹750/prescriber seat/month | + reconciliation, audit export, org analytics |
| **Network** | Multi-facility | Contract, ₹8–25 lakh/year | + multi-facility, configurable workflow, SSO, SLA |
| **API Platform** | Vendors | ₹50,000/month platform fee + ₹1/call over 100k | Identity, screening, reconciliation endpoints |
| **Research** | Pharma/CRO/academic | ₹5–20 lakh/year licence | Governed evaluation environment, dataset registry |

### 3.1 Discounting policy (proposed)

| Situation | Discount | Cap |
|---|---|---|
| Design partner (phase 1) | 100% — free, written agreement | 3 customers, 6 months |
| Paid pilot (phase 2) | 50% | 5 customers, 6 months |
| Annual prepay | 15% | — |
| Multi-year | 20% | — |
| **Never** | Below 40% of list for a reference logo | — |

The last row matters: a discount given for a logo is a permanent anchor that every
later buyer learns about.

---

## 4. Experiments to run, in order

Each experiment has a decision rule written **before** it runs, which is the only
way to avoid rationalising the result afterwards.

| # | Experiment | Method | Decision rule |
|---|---|---|---|
| P-1 | Willingness to pay, clinic | 10 discovery interviews ending with a price card: "at ₹2,500/seat, would you…" | ≥4 of 10 say yes unprompted → price holds |
| P-2 | Willingness to pay, hospital | 8 interviews with chief pharmacists | ≥3 of 8 advance to procurement discussion |
| P-3 | Flag-volume tolerance | Show 5 real (de-identified or synthetic) screening outputs; ask what they would do with each | If >30% are judged "not worth showing", the engine needs tuning before pricing matters |
| P-4 | API price sensitivity | 6 vendor interviews; present platform fee + per-call | ≥2 accept a paid pilot at ≥50% of hypothesis |
| P-5 | Discount depth | Track every discount requested in phase 2 | If median discount >30%, list price is wrong |

### 4.1 The experiment that must run first

**P-3, not P-1.** Asking a buyer what they would pay for an unspecified capability
produces a polite number. Showing them five real outputs and watching which ones
they dismiss measures whether the product is useful. Price a product nobody wants
and the answer is meaningless.

---

## 5. Known pricing traps

| Trap | Why it is a trap here | Avoidance |
|---|---|---|
| Pricing per screening call | Punishes use; clinically counterproductive | Per seat for clinical tier |
| Free tier for consumers | Creates a support burden and a patient-safety surface with no revenue | No consumer tier before regulatory position exists |
| Undercutting on price to win the first logo | Sets a permanent anchor | Discount for a logo must be time-boxed and contractual |
| Bundling the API free with clinical seats | Destroys the API line's standalone value | Separate SKUs, separate buyers |
| Quoting before the licensing cost is known | Could sell below cost for every contract signed | No quotes until licensing is priced |

### 5.1 The trap that is specific to this business

**Selling a paid pilot before the corpus licence is resolved is not a pricing
error — it is a licence breach.** The interaction corpus is CC BY-NC-SA;
NonCommercial forbids revenue-generating use. Every pricing experiment above that
involves a *paid* transaction is therefore blocked until
`docs/data/DATA_LICENSING_REGISTER.md` is resolved.

Discovery interviews (P-1, P-2, P-3) are unaffected — they involve no revenue.

---

## 6. What is not being published

There is no public price list, no website pricing page, and no quote in any
document. A published price is a commitment the company cannot yet honour because
the cost base is unknown. The first price that becomes external must come after P-3
and after the licensing question is priced.

---

## 7. Status summary

| Element | State |
|---|---|
| Pricing unit decided | Hypothesis — per seat + metered API |
| Tier structure | Hypothesis |
| Prices | **Untested hypotheses** |
| Willingness to pay measured | **No** |
| Cost base known | **No** — corpus licensing unpriced |
| Paid experiments permissible | **No** — blocked on licence |
| Quotes issued | **Zero** |
