# Five-Year Financial Model

**Document ID:** FIN-001
**Version:** 1.0
**Status:** `FINANCIAL SCENARIO` — **every figure is an assumption. No revenue has been earned, no cost has been incurred, no contract exists.**
**Date:** 2026-12-26
**Currency:** INR (₹). 1 crore = ₹10,000,000.

> **What this document is.** A planning model built from stated assumptions, with
> three scenarios, so that the founder can see what would have to be true. It is
> not a forecast. It has no basis in observed customer behaviour, because there is
> no customer behaviour to observe. Any reader who treats a number here as a
> projection has misread it.

---

## 1. The assumptions everything rests on

Each is labelled with confidence, because they are not equally reliable.

| # | Assumption | Value (base case) | Confidence | Would be falsified by |
|---|---|---|---|---|
| A-1 | Corpus licensing cost, annual | **₹18 lakh** (year 1, rising) | **Very low** — no quote obtained | Any actual vendor quote |
| A-2 | First paid customer, months from start | 9 | Low | First discovery interviews |
| A-3 | Clinic ACV | ₹1.2 lakh | Low | Price-card reactions |
| A-4 | Mid-sized hospital ACV | ₹5.0 lakh | Low | Hospital procurement conversations |
| A-5 | Network ACV | ₹15 lakh | Very low | Network conversations (none held) |
| A-6 | API platform ACV | ₹6 lakh | Low | Vendor technical evaluations |
| A-7 | Gross logo churn, annual | 12% | Very low | First renewal cycle |
| A-8 | Net revenue retention | 112% | Very low | Seat expansion data |
| A-9 | Blended CAC, clinical | ₹1.4 lakh | Very low | Observed sales cycles |
| A-10 | Founder + early team cost, year 1 | ₹48 lakh | Medium | Actual hiring |
| A-11 | Regulatory + QMS cost to first market | ₹35 lakh over 18 months | Low | Consultant quotes |
| A-12 | Sales cycle, clinic / hospital / network | 3 / 6 / 10 months | Low | Observed cycles |

### 1.1 The assumption that can break the model

**A-1 (corpus licensing) is not merely uncertain; it is unresolved in kind.** The
current corpus is CC BY-NC-SA and cannot be used commercially at any price. The
model assumes a commercial licence can be obtained at ₹18 lakh/year. If the actual
figure is ₹60 lakh, the base case never reaches profitability and the company must
pursue in-house corpus authorship (option D in the licensing register), which pushes
break-even out by 12–18 months.

Every margin in this document is therefore provisional on a number nobody has been
quoted.

---

## 2. Revenue build — base case

Customers acquired per year, by segment. These are *new logos*, cumulative.

| Segment | Y1 | Y2 | Y3 | Y4 | Y5 |
|---|---|---|---|---|---|
| Clinics | 2 | 12 | 35 | 70 | 120 |
| Mid-sized hospitals | 1 | 6 | 18 | 40 | 70 |
| Networks | 0 | 1 | 3 | 7 | 12 |
| API / vendors | 1 | 3 | 8 | 16 | 28 |
| **New logos** | **4** | **22** | **64** | **133** | **230** |
| **Cumulative** | **4** | **26** | **90** | **223** | **453** |

### 2.1 Why these numbers

They describe a company that is **sales-led and slow in year 1, then compounding**.
Four customers in year one is deliberately unimpressive: the product cannot be sold
before the corpus licence is resolved and the regulatory position is stated, and
both take most of year one. A model showing twenty customers in year one would be
fiction.

### 2.2 Recurring revenue (₹ lakh)

| Line | Y1 | Y2 | Y3 | Y4 | Y5 |
|---|---|---|---|---|---|
| Clinical subscriptions | 29 | 145 | 480 | 1,180 | 2,410 |
| Enterprise / networks | 0 | 15 | 60 | 165 | 330 |
| API platform + usage | 6 | 24 | 82 | 210 | 420 |
| Implementation / services | 4 | 18 | 55 | 120 | 210 |
| **Total revenue** | **39** | **202** | **677** | **1,675** | **3,370** |

**Read these as ₹ lakh.** Year 5 revenue is ₹33.7 crore. That is a real business and
it is also five years away, contingent on every assumption above surviving contact
with customers.

---

## 3. Cost structure — base case (₹ lakh)

| Line | Y1 | Y2 | Y3 | Y4 | Y5 |
|---|---|---|---|---|---|
| Salaries and contractors | 48 | 145 | 340 | 700 | 1,180 |
| Corpus licensing (A-1) | 18 | 22 | 30 | 45 | 65 |
| Cloud and infrastructure | 4 | 14 | 38 | 92 | 175 |
| Regulatory, QMS, clinical | 22 | 30 | 35 | 45 | 60 |
| Legal, insurance, audit | 8 | 14 | 22 | 38 | 55 |
| Sales and marketing | 6 | 30 | 110 | 290 | 590 |
| Data acquisition / research | 5 | 10 | 20 | 35 | 55 |
| General and admin | 8 | 18 | 38 | 70 | 115 |
| **Total operating cost** | **119** | **283** | **633** | **1,315** | **2,295** |
| **EBITDA** | **(80)** | **(81)** | **44** | **360** | **1,075** |

### 3.1 The shape of the P&L

Three years of losses, break-even in year 3, then operating leverage. This is the
normal shape for enterprise SaaS with a compliance burden — but note that the year-3
break-even depends on the corpus licence staying near ₹30 lakh. If it triples, the
year-3 EBITDA becomes negative again.

### 3.2 Gross margin

| | Y1 | Y2 | Y3 | Y4 | Y5 |
|---|---|---|---|---|---|
| Gross margin % | 42% | 62% | 72% | 76% | 79% |

Year 1 is low because the corpus licence is a fixed cost against tiny revenue. This
is the honest consequence of A-1: **the licence is a fixed cost that a small
business pays in full.**

---

## 4. Three scenarios

| Variable | Conservative | Base | Aggressive |
|---|---|---|---|
| First paid customer | Month 14 | Month 9 | Month 6 |
| Clinic ACV | ₹0.8 lakh | ₹1.2 lakh | ₹1.8 lakh |
| Hospital ACV | ₹3.5 lakh | ₹5.0 lakh | ₹7.5 lakh |
| Year-5 logos | 210 | 453 | 780 |
| Churn | 20% | 12% | 8% |
| Corpus licence, Y3 | ₹30 lakh | ₹30 lakh | ₹22 lakh (own corpus) |

### 4.1 Year-5 outcome, by scenario (₹ crore)

| Metric | Conservative | Base | Aggressive |
|---|---|---|---|
| Revenue | ₹11.5 cr | ₹33.7 cr | ₹71.0 cr |
| EBITDA | ₹1.6 cr | ₹10.8 cr | ₹29.5 cr |
| EBITDA margin | 14% | 32% | 42% |
| Cumulative cash required | ₹3.4 cr | ₹2.1 cr | ₹1.4 cr |

**The conservative case still needs ₹3.4 crore of external capital** before it turns
cash-positive. This is why the pre-seed round is not optional.

---

## 5. Cash, burn and runway

### 5.1 Base case cash flow (₹ lakh)

| | Y1 | Y2 | Y3 | Y4 | Y5 |
|---|---|---|---|---|---|
| Opening cash | 0 | 28 | 15 | 96 | 428 |
| Equity raised | 300 | 0 | 900 | 0 | 1,800 |
| EBITDA | (80) | (81) | 44 | 360 | 1,075 |
| Working capital | (2) | (8) | (15) | (28) | (45) |
| Capex | (2) | (4) | (8) | (15) | (25) |
| **Closing cash** | **216** | **(65)** | **936** | **1,413** | **4,233** |

**Note the negative closing cash in year 2.** That is the model telling the truth:
a ₹3 crore pre-seed does not reach the seed round comfortably. Either the seed
closes in month 20–22, or the burn must be lower.

### 5.2 Monthly burn, base case

| Period | Net burn / month (₹ lakh) | Runway on ₹3 cr |
|---|---|---|
| Months 1–6 | 8 | 37 months |
| Months 7–12 | 11 | 27 months |
| Months 13–18 | 14 | 21 months |
| Months 19–24 | 16 | 19 months |

**Runway on a ₹3 crore pre-seed is roughly 19–24 months**, which is tight for a
business whose first paid customer arrives in month 9 and whose sales cycle is
6 months for the mid-market.

---

## 6. Financing plan

| Round | Timing | Amount | Use | Milestone it buys |
|---|---|---|---|---|
| **Pre-seed** | Month 0 | **₹2–4 cr** | Corpus licence, regulatory assessment, first 2 hires, design partners | First paid customers; regulatory position stated |
| **Seed** | Month 18–24 | **₹8–15 cr** | Sales team, clinical team, QMS certification, second market | ₹1.5–2 cr ARR; certified QMS |
| **Series A** | Month 36–48 | **₹30–60 cr** | Scale sales, multi-market, corpus ownership | ₹8–10 cr ARR; category position |
| Growth | Only if justified | — | — | Not modelled |

### 6.1 The pre-seed use of funds (₹3 crore)

| Allocation | Amount | Why |
|---|---|---|
| Corpus licensing, year 1 | ₹18 lakh | Unblocks any commercial sale |
| Regulatory assessment + QMS start | ₹35 lakh | Unblocks the regulated market |
| Clinical lead + clinical pharmacist (part-time/fractional) | ₹40 lakh | Required to sign any rule |
| Founding engineer / backend | ₹60 lakh | Platform completion |
| Founder living cost | ₹24 lakh | 24 months at ₹1 lakh |
| Legal, incorporation, IP | ₹15 lakh | Prerequisite for invoicing |
| Sales and discovery | ₹12 lakh | 29 interviews, travel |
| Contingency (10%) | ₹30 lakh | The licence quote will exceed the estimate |
| **Total** | **₹2.34 cr** | Leaves headroom inside a ₹3 cr round |

### 6.2 What the pre-seed must prove

Not revenue. The pre-seed's job is to remove the two existential unknowns:

1. **The corpus is licensable at a viable price** (or an in-house path is viable).
2. **The regulatory classification is known** and the path to market is costed.

If both are answered, the seed is fundable on a real plan. If either is still open
at month 18, the seed will be very hard.

---

## 7. Sensitivity: what actually moves the outcome

| Variable | Change | Year-5 EBITDA impact |
|---|---|---|
| Corpus licence cost | ₹30L → ₹90L | **−₹60 lakh/yr (−₹3 cr cumulative)** |
| Hospital ACV | ₹5L → ₹3.5L | −₹4.5 crore |
| Churn | 12% → 20% | −₹6.8 crore |
| First customer | Month 9 → Month 14 | −₹2.9 crore |
| Sales hire timing | Year 3 → Year 2 | +₹1.2 crore revenue, −₹0.8 crore EBITDA |

**The two variables that dominate are corpus cost and churn.** Product quality,
feature velocity and engineering spend are all second-order by comparison — which is
the opposite of where an engineering-led founding team naturally focuses.

---

## 8. Tax and structure

**Not modelled.** Tax treatment depends on the corporate structure, which is not
decided (see `docs/fundraising/CAP_TABLE_SCENARIOS.md` and
`reports/global-platform/UNRESOLVED_DECISIONS.md` UD-02). Specific items requiring
professional advice:

- Entity form and jurisdiction (India private limited vs. other).
- Whether losses can be carried forward and for how long.
- ESOP taxation at grant, vest and exercise.
- Capital gains treatment on a future liquidity event.
- Whether an international holding structure is advisable, and its cost.

**No tax figure in this document should be relied on.** None is presented.

---

## 9. What would make this model wrong

| Risk | Effect |
|---|---|
| Corpus cannot be licensed at viable cost | Model fails; requires in-house corpus (12–18 month delay) |
| Regulatory class III | ₹1.5–3 cr additional cost, 18–24 month delay |
| Buyers will not pay for advisory screening | Revenue never starts; model is void |
| Incumbent EMR bundles screening free | Price collapses; ACV falls 50–70% |
| A safety incident | Reputational; could end the company |
| Founder cannot recruit a clinical lead | Cannot sign rules; cannot sell |

---

## 10. Honest summary

| Question | Answer |
|---|---|
| Is this a forecast? | **No** — a scenario model |
| Does any figure have observed evidence? | **No** |
| Is year-5 revenue plausible? | It is *possible* if every assumption holds; it is not predictable |
| Is the pre-seed necessary? | **Yes** — conservative case needs ₹3.4 cr before cash-positive |
| Is the corpus cost known? | **No** — and it dominates the model |
| Can the model support a fundraising conversation? | Yes, if presented as a scenario with its assumptions visible |

> **This model does not promise any outcome, and specifically does not promise the
> founder's ₹100 crore objective.** That objective is analysed separately in
> `docs/fundraising/FOUNDER_WEALTH_MODEL.md`, which shows what exit valuation would
> be required under different ownership assumptions — and how far that is from what
> this model projects.
