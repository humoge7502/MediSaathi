# Cap Table Scenarios

**Document ID:** FIN-002
**Version:** 1.0
**Status:** `FINANCIAL SCENARIO` — no company is incorporated, no shares exist, no round has closed
**Date:** 2026-12-26
**Currency:** INR

> **No company exists.** There is no share register, no shareholders' agreement, no
> ESOP pool, and no valuation. Everything below is a model of what the cap table
> *would* look like under stated assumptions, so that dilution can be understood
> before it is negotiated. This is not legal or tax advice; every structure decision
> requires a company secretary and a tax professional.

---

## 1. Starting assumption

| Item | Assumption |
|---|---|
| Founders | 1 (the founder) — **assumed**, not confirmed |
| Founder equity at incorporation | 100% |
| Initial authorised capital | Modelled at 10,000 equity shares of ₹10 |
| ESOP pool | Created at incorporation or at first round |

**If there are multiple founders, every number below changes** and the founder's
final ownership is divided accordingly. This model assumes a single founder because
the objective is stated in the first person; it must be replaced with fact once the
founding team is settled.

---

## 2. The dilution reality

Dilution is multiplicative, not additive. A founder who sells 15% then 20% then 18%
does not retain 47% — they retain 0.85 × 0.80 × 0.82 = **55.8%**.

| Round | Amount | Pre-money | Post-money | New investor % | ESOP top-up | Founder % after |
|---|---|---|---|---|---|---|
| Incorporation | — | — | — | — | — | **100.0%** |
| ESOP pool at founding | — | — | — | — | 10.0% | **90.0%** |
| **Pre-seed** | ₹3.0 cr | ₹12 cr | ₹15 cr | 20.0% | 5.0% | **67.5%** |
| **Seed** | ₹12 cr | ₹48 cr | ₹60 cr | 20.0% | 5.0% | **50.6%** |
| **Series A** | ₹45 cr | ₹180 cr | ₹225 cr | 20.0% | 5.0% | **35.4%** |
| Series B (optional) | ₹150 cr | ₹600 cr | ₹750 cr | 20.0% | 4.0% | **25.8%** |

### 2.1 Reading the table

The founder reaches **35.4% after Series A** and **25.8% after a Series B**. The
stated objective is to preserve approximately **20–25% at a major liquidity event** —
so the model shows that objective is *achievable* if dilution is held to roughly 20%
per round and the company does not require more than four rounds.

**That is the good news, and it is contingent.** If any round prices down, or if a
bridge round is needed, or if the ESOP pool needs a larger top-up, the founder drops
below 20% before the exit.

---

## 3. Scenario comparison

| Scenario | Pre-seed | Seed | Series A | Series B | Founder at exit |
|---|---|---|---|---|---|
| **A — Disciplined** | ₹3 cr @ ₹15 cr post | ₹12 cr @ ₹60 cr | ₹45 cr @ ₹225 cr | — | **35.4%** |
| **B — One extra round** | ₹3 cr | ₹12 cr | ₹45 cr | ₹150 cr | **25.8%** |
| **C — Down round at seed** | ₹3 cr | ₹8 cr @ ₹40 cr post (25%) | ₹45 cr @ ₹180 cr | ₹150 cr | **24.4%** |
| **D — Bridge required** | ₹3 cr | ₹12 cr | ₹20 cr bridge @ flat | ₹45 cr @ ₹150 cr | **20.9%** |
| **E — Aggressive dilution** | ₹4 cr @ ₹12 cr post (33%) | ₹15 cr @ ₹50 cr (23%) | ₹60 cr @ ₹180 cr (25%) | ₹150 cr | **18.7%** |

**Scenario E is the one to avoid.** Taking a higher pre-seed at a lower valuation,
then continuing to dilute at 23–25% per round, takes the founder below the 20%
target before any exit.

### 3.1 The pre-seed trade-off, made explicit

| Pre-seed | Pre-money | Dilution | Founder after pre-seed | Comment |
|---|---|---|---|---|
| ₹2 cr | ₹10 cr | 16.7% | 71.2% (post-ESOP) | Slowest start; best ownership |
| ₹3 cr | ₹12 cr | 20.0% | 67.5% | Balanced |
| ₹4 cr | ₹12 cr | 25.0% | 61.9% | Faster start; costs 5.6 points permanently |

**A ₹1 crore larger pre-seed at the same valuation costs about 5.6 percentage points
of the company forever.** At a ₹1,500 crore exit that is roughly ₹84 crore of
personal proceeds. The founder should take the smallest round that reaches the seed
milestones, not the largest available.

---

## 4. ESOP pool

| Item | Assumption | Note |
|---|---|---|
| Pool at founding | 10% | Standard for a company that will hire a senior team |
| Top-up per round | 5% | Typical; taken from the founder, not the investors, unless negotiated otherwise |
| Vesting | 4 years, 1-year cliff, monthly thereafter | Market standard |
| Exercise price | FMV at grant | Indian tax treatment requires professional advice |
| Refresh grants | Annual, from the pool | Must be budgeted or the pool depletes early |

### 4.1 The pool is not free

Every percentage point of ESOP comes from the founder's holding. A 10% founding pool
plus three 5% top-ups costs the founder **25 percentage points** before investor
dilution is applied. This is why the model above shows 100% → 90% before the first
round.

### 4.2 Who the pool must cover

The clinical lead and clinical pharmacist are not optional hires — they are the
people who make the product sellable and defensible. A pool that cannot attract them
is a pool that is too small, regardless of what it does to the founder's percentage.

---

## 5. Liquidation preference

The clause that determines what the founder actually receives, and the one most
often misunderstood.

| Preference | Effect on founder proceeds at a low exit |
|---|---|
| **1× non-participating** (market standard) | Investors take the greater of 1× their money or their pro-rata share. Founder is not wiped out at a modest exit. |
| **1× participating** | Investors take 1× *and then* participate pro-rata. Materially worse for the founder. |
| **2× non-participating** | Investors take double their money first. Punishing at a low exit. |
| **Uncapped participating** | Avoid. It can leave the founder with almost nothing in a modest sale. |

### 5.1 Worked example — a ₹200 crore exit

Assume Series A closed at ₹225 crore post-money with ₹60 crore invested across
pre-seed, seed and A, and the founder holds 35.4%.

| Structure | Investor takes | Founder receives | Founder % of proceeds |
|---|---|---|---|
| 1× non-participating | ₹60 cr | ₹140 cr | 70% |
| 1× participating | ₹60 cr + 64.6% of remainder = ₹150 cr | ₹50 cr | 25% |
| 2× non-participating | ₹120 cr | ₹80 cr | 40% |

**The difference between the first and second row is ₹90 crore.** The liquidation
preference matters more than a few points of ownership, and it is negotiated once,
early, when the founder has the least leverage.

### 5.2 The negotiation position

**Accept:** 1× non-participating, with a carve-out for a small founder liquidity
tranche in a later round.
**Resist:** participation, multiples above 1×, and any anti-dilution that is not
broad-based weighted average.

---

## 6. Founder vesting

| Item | Proposal | Rationale |
|---|---|---|
| Vesting schedule | 4 years, monthly, **no cliff for the founder** | A founder cliff is punitive and unusual at incorporation |
| Acceleration, single trigger | None | Standard |
| Acceleration, double trigger | 12 months | Protects the founder if acquired and terminated |
| Reverse vesting at first round | Yes, of unvested shares | Investors will require it; better to plan than to be surprised |

**The double-trigger acceleration is worth negotiating at incorporation**, when it
costs nothing, rather than at the Series A, when it is a concession.

---

## 7. Structure decisions requiring professional advice

Recorded, not decided. See `reports/global-platform/UNRESOLVED_DECISIONS.md` UD-02.

| Decision | Options | Consequence |
|---|---|---|
| Entity jurisdiction | India private limited; India + Singapore holdco; India + US holdco | Affects fundraising reach, tax, and the regulatory licence route |
| Whether to flip | Indian entity as subsidiary of an offshore holdco | Common for global SaaS; expensive and taxable if done late |
| ESOP scheme | Indian ESOP vs. offshore option plan | Tax treatment at exercise and sale differs materially |
| Founder share class | Ordinary vs. differential voting | Founder control vs. investor expectation |

### 7.1 The sequencing trap

**A "flip" done after the seed round is far more expensive than one done before it.**
If a global company with international investors is the intent — and the stated
objective is a large international company — the structure should be decided
**before incorporation**, not after the first cheque.

This is the single most expensive decision in this document to get wrong, and it is
the cheapest to get right now.

---

## 8. Ownership summary against the stated objective

| Objective | Model outcome | Verdict |
|---|---|---|
| Preserve ~20–25% at a major liquidity event | 25.8% after four rounds (Scenario B); 35.4% after three (Scenario A) | **Achievable**, contingent on disciplined dilution |
| Avoid dropping below 20% | Scenario E (aggressive dilution) reaches 18.7% | **Risk is real** if rounds are priced poorly |
| Preserve ability to grow | Requires the pool to attract a clinical lead | Compatible, at the cost of ~25 points over the life of the company |

**The objective is achievable but not automatic.** It depends more on the terms
negotiated in the first two rounds than on the exit price.

---

## 9. Status summary

| Element | State |
|---|---|
| Company incorporated | **No** |
| Shares issued | **None** |
| ESOP pool | **Does not exist** |
| Rounds closed | **None** |
| Valuation agreed | **None** |
| Cap table | **This is a model, not a register** |
| Structure decided | **No** — UD-02 open |
| Legal/tax review | **None** |
