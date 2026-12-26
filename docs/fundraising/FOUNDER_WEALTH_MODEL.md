# Founder Wealth Model

**Document ID:** FIN-003
**Version:** 1.0
**Status:** `FINANCIAL SCENARIO` — arithmetic on assumptions, not a prediction
**Date:** 2026-12-26
**Currency:** INR (₹ crore)

> **This document does not promise a ₹100 crore outcome.** It answers a narrower
> and more useful question: *if* the founder holds a given percentage of a company
> that exits at a given valuation, what gross proceeds follow — and therefore what
> exit valuation the objective requires under each ownership assumption. Whether
> that valuation is achievable is a separate question, addressed in §7, and the
> honest answer today is that it is not predictable from any evidence the company
> holds.

---

## 1. The arithmetic, separated into its four distinct quantities

These are routinely conflated in founder conversations, and conflating them
produces expectations that cannot be met.

| Quantity | Definition | Why it differs |
|---|---|---|
| **Company valuation** (post-money) | Price per share × fully diluted shares, at the round | Set by negotiation, not by the business |
| **Enterprise value** | Company valuation − net cash + debt | A company with ₹20 crore in the bank is worth less to a buyer than its headline valuation |
| **Equity value** | What is actually distributed to shareholders at exit | Enterprise value ± working capital, minus transaction costs |
| **Founder gross proceeds** | Equity value × founder ownership % − liquidation preferences owed to others first | The preference is taken off the top |
| **Founder after-tax proceeds** | Gross − capital gains tax − any transaction bonuses or holdbacks | Depends on structure and holding period; see §6 |

**The gap between the first and the last can exceed 50%.** A ₹1,000 crore
"valuation" headline and a founder's bank balance are separated by enterprise-value
adjustments, preference stacks, transaction costs and tax.

---

## 2. The required exit, by ownership

Solving for gross proceeds of **₹100 crore**:

| Founder ownership at exit | Required equity value | Required enterprise value (assuming ₹20 cr net cash) |
|---|---|---|
| 40% | ₹250 cr | ₹230 cr |
| 35% | ₹286 cr | ₹266 cr |
| 30% | ₹333 cr | ₹313 cr |
| **25%** | **₹400 cr** | **₹380 cr** |
| **20%** | **₹500 cr** | **₹480 cr** |
| 15% | ₹667 cr | ₹647 cr |
| 10% | ₹1,000 cr | ₹980 cr |

### 2.1 The two facts in this table

1. **At the targeted 20–25% ownership, the company must exit at ₹400–500 crore of
   equity value** for the founder to gross ₹100 crore.
2. **Every 5 percentage points of ownership is worth roughly ₹100 crore of required
   exit value at this level.** This is why the dilution discipline in
   `CAP_TABLE_SCENARIOS.md` matters more than almost any operating decision.

### 2.2 What ₹400–500 crore means as a business

| Metric | Value implied |
|---|---|
| ARR at exit (SaaS multiple of 5–8×) | ₹50–100 crore ARR |
| Customers at ₹5 lakh average ACV | 1,000–2,000 |
| Or: customers at ₹15 lakh average ACV | 330–660 |

For context, the base-case financial model projects **₹33.7 crore revenue at year
5**. A ₹400 crore exit is therefore not a year-5 event under the base case — it is
a year 7–10 event, or it requires the aggressive case to hold, or it requires an
acquirer paying a strategic premium rather than a revenue multiple.

**This is the single most important sentence in this document.** The objective is not
unreachable; it is reachable on a timeline longer than the financial model covers,
and only if the company does not stall.

---

## 3. After-tax proceeds

**Tax is not modelled, because the structure is not decided.** The figures below are
illustrative brackets, not advice. A company secretary and tax professional must
produce the actual number before any founder relies on it.

| Scenario | Gross proceeds | Illustrative effective tax | Illustrative net |
|---|---|---|---|
| Indian resident, long-term capital gains on unlisted shares | ₹100 cr | ~10–12% plus surcharge and cess | **~₹85–88 cr** |
| Indian resident, short-term (held < 24 months) | ₹100 cr | Slab rate, potentially ~35–40% | ~₹60–65 cr |
| Offshore holdco, treaty-dependent | ₹100 cr | Structure-dependent | **Requires professional advice** |
| ESOP-derived shares | ₹100 cr | Perquisite tax at exercise + capital gains | **Requires professional advice** |

### 3.1 The holding-period trap

The difference between long-term and short-term treatment on ₹100 crore is
**roughly ₹25 crore**. If a liquidity event is foreseeable, the holding period of
the shares matters as much as the price. This is a planning decision made years
before the event, not at it.

### 3.2 Why the objective should be stated net, not gross

A ₹100 crore *gross* target and a ₹100 crore *net* target are different objectives
requiring different exit valuations — roughly ₹400 crore versus ₹460–470 crore of
equity value at 25% ownership. The founder should decide which is intended, because
the plan differs.

---

## 4. Exit scenarios, worked

Assumptions: founder at 25% post-Series A, 1× non-participating preference, ₹60
crore invested across all rounds, ₹8 crore transaction costs.

| Exit equity value | Preference outcome | Founder gross | Founder % of proceeds |
|---|---|---|---|
| ₹150 cr | Investors take 1× (₹60 cr); founder takes 25% of remainder pro-rata | ₹22.5 cr | 15% |
| ₹300 cr | Preference converts to pro-rata (better for investors to convert) | ₹75 cr | 25% |
| **₹400 cr** | Converts to pro-rata | **₹100 cr** | **25%** |
| ₹600 cr | Converts | ₹150 cr | 25% |
| ₹1,000 cr | Converts | ₹250 cr | 25% |

### 4.1 The threshold that matters

The preference only binds below roughly ₹240 crore (where 1× of ₹60 crore exceeds
25% pro-rata). **Above that threshold, the founder receives a clean 25% of the
equity value.** This is why 1× non-participating is the only acceptable structure:
it stops binding exactly when the founder starts making meaningful money.

### 4.2 With participating preference (to show why it must be refused)

At a ₹400 crore exit with 1× **participating** preference:

| Step | Amount |
|---|---|
| Investors take 1× preference | ₹60 cr |
| Remaining | ₹340 cr |
| Investors also take 25% of remaining | ₹85 cr |
| Founder receives | **₹255 cr × 25% = ₹63.75 cr** |
| **Difference from non-participating** | **−₹36.25 crore** |

At a ₹1,000 crore exit the gap widens to roughly **−₹60 crore**. The clause costs
more than a full dilution round.

---

## 5. The founder ownership simulator

Use this to test any dilution path before negotiating it.

```
Inputs:
  p0 = founder % at incorporation (100, minus ESOP pool)
  For each round i: d_i = dilution % of post-money taken by new investors
                    e_i = ESOP top-up % of post-money
  p_final = p0 × Π(1 − d_i − e_i)

Then:
  required_equity_value = target_gross / p_final
```

### 5.1 Worked paths

| Path | Rounds (dilution, ESOP) | Founder at exit | Required exit for ₹100 cr |
|---|---|---|---|
| A | 20/5, 20/5, 20/5 | 35.4% | **₹282 cr** |
| B | 20/5, 20/5, 20/5, 20/4 | 25.8% | **₹388 cr** |
| C | 16.7/5, 18/5, 20/5 | 41.3% | ₹242 cr |
| D | 25/5, 22/5, 22/5, 18/4 | 21.9% | ₹457 cr |
| E | 33/5, 23/5, 25/5, 20/4 | 16.8% | ₹595 cr |

**Path C** — taking a smaller pre-seed at a lower valuation and holding each
subsequent round to ~18–20% — requires only **₹242 crore** of exit value. That is
less than half of what Path E requires.

### 5.2 The insight the simulator produces

**Founder wealth is more sensitive to early dilution than to exit price.** A
founder who takes 33% dilution at pre-seed instead of 20% needs a company nearly
twice as large to reach the same personal outcome. The negotiation that matters most
happens when the company is worth least and the founder has least leverage — which
is exactly why it is usually lost.

---

## 6. Strategic-premium exits

A strategic acquirer may pay more than a revenue multiple because of synergies,
customer access, or to remove a competitor. This is where a ₹400 crore exit becomes
plausible on a smaller revenue base.

| Buyer type | What they pay for | Multiple tendency |
|---|---|---|
| Clinical information incumbent | Corpus + rule registry + customer base | Highest — removes a competitor and gains content |
| EHR / hospital system vendor | Integration surface + installed base | Moderate — values the customers, not the tech |
| Pharmacy chain / distributor | Workflow position | Moderate |
| Private equity (control buyout) | Cash flow | Lowest — 3–5× EBITDA, not revenue |
| Financial sponsor (growth) | Growth rate | Revenue multiple, but no synergy premium |

### 6.1 What makes the company attractive to the highest-paying buyer

Not revenue. **The asset a clinical-information incumbent cannot easily build is a
governed, versioned, clinically-signed rule corpus with an evidence trail.** That
asset does not exist yet — it is the Phase-4 work. Building it is simultaneously the
correctness programme and the exit-value programme.

This is the strategic argument for prioritising the rule registry over feature
breadth, and it is worth stating plainly because it inverts the natural engineering
instinct.

---

## 7. Honest assessment against the objective

| Question | Answer |
|---|---|
| Is ₹100 crore gross arithmetically reachable? | **Yes** — at ~₹400–500 crore equity value with 20–25% ownership |
| Is ₹400–500 crore equity value reachable? | **Unknown.** It requires ₹50–100 crore ARR at a normal multiple, or a strategic premium on a smaller base. The base case model reaches ₹33.7 crore revenue at year 5. |
| On what timeline? | Year 7–10 under the base case, not year 5 |
| What is the single biggest risk to it? | Not dilution — **the corpus licence**. If the corpus cannot be licensed commercially, the business does not start |
| What is the second biggest? | Failure to build the governed rule registry, which is the asset a strategic buyer would pay the premium for |
| Can the founder control the outcome? | Partially. Dilution, ownership discipline and asset-building are controllable. Exit timing and buyer appetite are not. |
| Should this document be shown to an investor? | **Only** with §7 intact. A founder wealth model presented without its uncertainty is a misleading document. |

### 7.1 What must not be said

- "The company will be worth ₹500 crore." It may not be worth anything.
- "The founder will make ₹100 crore." The objective is not a forecast.
- Any statement implying an acquirer has been identified or approached. None has.

---

## 8. Recommendations that follow from the arithmetic

1. **Take the smallest viable pre-seed.** A ₹1 crore larger round at the same
   valuation costs ~5.6 points permanently, worth ~₹84 crore of required exit value
   at this level.
2. **Negotiate 1× non-participating preference and refuse participation.** The
   clause is worth ₹36–60 crore at the target exits.
3. **Decide the holding structure before incorporation.** A flip after the seed is
   materially more expensive, and the holding period affects tax by up to ₹25 crore.
4. **Prioritise the governed rule registry over feature breadth.** It is the asset
   the premium-paying buyer wants and the thing a competitor cannot copy quickly.
5. **Resolve the corpus licence before anything else.** Every number in this
   document is conditioned on a business that is permitted to operate.

---

## 9. Status summary

| Element | State |
|---|---|
| Company valuation | **None** — no company, no round |
| Shares issued | **None** |
| Exit contemplated | **No** — no approach made, no counterparty identified |
| ₹100 crore outcome | **Not promised, not forecast** |
| Arithmetic of the requirement | Computed above |
| Tax treatment | **Not modelled** — requires professional advice |
| Structure | **Undecided** — UD-02 |
