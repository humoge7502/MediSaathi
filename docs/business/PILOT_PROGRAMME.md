# Pilot Programme

**Document ID:** BIZ-006
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — **no pilot has been agreed, proposed, or discussed with any organisation**
**Date:** 2026-12-26

> **No pilot exists.** This document specifies how a pilot would be designed,
> governed and evaluated, so that the first one is a controlled evaluation rather
> than an informal favour. It also records the preconditions that make a pilot
> lawful — several of which are not met.

---

## 1. What a pilot is for

A pilot answers one question: **does this change the workflow in a way the
organisation values enough to pay for?**

It is not a free trial, a reference-building exercise, or a way to get a logo. Those
framings produce pilots that nobody evaluates and that end without a decision —
which is worse than no pilot, because it consumes the organisation's goodwill and the
company's credibility.

### 1.1 The pilot must be able to fail

If the success criteria cannot be failed, the pilot is theatre. Every pilot below has
explicit failure conditions and a defined consequence of failing: the company walks
away, or the product changes, or the market thesis is abandoned.

---

## 2. Preconditions — several are not met

No pilot may begin until **all** of these are satisfied.

| # | Precondition | State | Why it blocks |
|---|---|---|---|
| 1 | **Lawful corpus licence** | **NOT MET** — corpus is CC BY-NC-SA | A paid pilot is a licence breach; even a free one generates derivative-work exposure |
| 2 | Written pilot agreement (not an MOU) | **NOT MET** — no template | Without it, roles, data handling and liability are undefined |
| 3 | Data processing agreement | **NOT MET** | Patient data requires a lawful basis and a processor arrangement |
| 4 | Ethics/institutional approval where required | **NOT MET** | Any use with identifiable records requires it |
| 5 | Company incorporated with insurance | **NOT MET** | Cannot contract; uninsured clinical exposure |
| 6 | Clinical Lead appointed | **NOT MET** | No one to train reviewers or adjudicate disputes |
| 7 | Incident and complaint route | **NOT MET** | A safety event in a pilot with no route is a crisis |
| 8 | Security position disclosed and accepted | **PARTIAL** — can be disclosed honestly | Buyer must accept the current control gaps in writing |
| 9 | Product deployed in a controlled environment | **NOT MET** — no hosting provisioned | — |
| 10 | Success criteria agreed and measurable | **NOT MET** — per pilot | — |

**Preconditions 1, 3, 5 and 6 are hard blockers that no amount of product work
resolves.** This is why the human action register puts incorporation, licence and
clinical lead ahead of everything commercial.

---

## 3. Pilot design

### 3.1 Shape

| Element | Design |
|---|---|
| Duration | 8–12 weeks (long enough to see a repeat workflow, short enough to hold attention) |
| Scope | One department or one pharmacy shift, not the whole organisation |
| Users | 3–10 pharmacists or prescribers |
| Volume | Real prescriptions, with patient identifiers removed before processing where the workflow permits |
| Data handling | De-identified where possible; if identifiable, DPA + ethics approval required |
| Fee | **Paid at a reduced rate** — free pilots do not get evaluated seriously (see §6) |

### 3.2 What is measured

| Metric | Definition | Why it matters |
|---|---|---|
| **Flag volume** | Findings per 100 prescriptions, by severity | The single best predictor of whether users will keep using it |
| **Override rate** | Proportion of findings dismissed, by severity | A high override rate on severe findings is a design failure signal |
| **Time to review** | Median and IQR per case | The core workflow-value claim |
| **Confirm-queue resolution rate** | Proportion of queued items resolved, not abandoned | Measures whether human oversight is actually happening |
| **Discrepancies detected** | Reconciliation findings per case | The reconciliation value claim |
| **Adoption** | Daily active users / invited users | A tool nobody opens has no value regardless of accuracy |
| **Serious safety events** | Any incident attributable to the system | The gating safety metric |

### 3.3 The metric that decides everything

**Flag volume.** If the engine flags 40% of prescriptions, the pilot will fail
regardless of accuracy, because users will stop reading. If it flags 8% and half of
those are clinically meaningful, it will succeed.

This has never been measured on a realistic prescription mix. It is the single most
important number the company does not have.

---

## 4. Pilot protocol

| Week | Activity | Output |
|---|---|---|
| −2 | Agreement signed; DPA executed; baseline data collected | Signed documents; baseline metrics |
| 0 | Deployment; reviewer training | Trained users; system live |
| 1 | Daily check-ins | Early friction identified |
| 2–3 | Steady use; first data review | Preliminary flag volume |
| 4 | Mid-point review with the champion | Adjustment decision |
| 5–8 | Continued use | Full metric set |
| 9 | Data analysis | Draft results |
| 10 | Results review with the buyer | Go/no-go conversation |
| 11 | Decision: contract, extend, or stop | Written outcome either way |

### 4.1 The mid-point review is mandatory

A pilot allowed to run eight weeks without a checkpoint discovers at week ten that the
workflow does not fit. The midpoint exists to fail fast or fix early.

---

## 5. Success and failure criteria

Defined **before** the pilot starts, per site, in the agreement.

### 5.1 Success (leads to a contract conversation)

| Criterion | Threshold |
|---|---|
| Flag volume | Within the buyer's stated tolerance (agreed at kickoff) |
| Severe-finding override rate | Below 30% |
| Adoption | ≥70% of invited users active in the final four weeks |
| Clinically meaningful findings | Buyer's clinical lead judges ≥50% of flagged items worth surfacing |
| No attributable safety event | Zero |
| Time to review | Reduced versus baseline, or equal with better documentation |

### 5.2 Failure (leads to a written stop)

| Criterion | Consequence |
|---|---|
| Flag volume exceeds tolerance by more than 2× | Stop; the engine needs tuning before any further pilot |
| Severe-finding override rate above 50% | Stop; the findings are not trusted |
| Adoption below 40% | Stop; the workflow does not fit |
| Any attributable safety event | Immediate suspension; incident process engaged |
| Buyer cannot identify a budget owner by week 8 | Stop; there is no purchase reason |

### 5.3 The failure that must be recorded

**A failed pilot is a result, not an embarrassment.** It must be written up with the
same rigour as a success and shared internally, because the reason for failure is the
most valuable product input the company will get. A pilot that is quietly abandoned
teaches nothing.

---

## 6. Should pilots be free?

**No, and this is a considered position.**

| Model | Effect |
|---|---|
| Free pilot | Low commitment from the buyer; rarely evaluated; ends without a decision; sets a precedent that the product is free to try indefinitely |
| Paid pilot (50% of list) | Buyer assigns an owner and a budget; evaluation actually happens; converts to contract at a far higher rate |

A **fully free design-partner engagement** is different and is appropriate in Phase 1:
a small number of organisations, under a written agreement, with an explicit exchange
— they get the product free, the company gets workflow access, measured data and a
reference if successful. That is a partnership, not a pilot.

---

## 7. Pilot agreement — required terms

For legal review, not for the seller to draft.

| Term | Position |
|---|---|
| Scope | Named department, named users, named duration |
| Data handling | DPA attached; de-identification approach specified |
| Liability | Software advises; the professional decides; vendor does not assume clinical liability |
| Safety events | Defined reporting route and timelines |
| Termination | Either party, with data return |
| Evaluation | Success criteria attached as a schedule |
| Reference rights | Explicitly **not** granted by the pilot agreement; separate permission required |
| Fees | Amount, invoicing, what happens if terminated early |

---

## 8. Pilot-to-contract conversion

| Signal during pilot | Action |
|---|---|
| Success criteria met, budget owner identified | Propose the contract at the results meeting |
| Success criteria met, no budget owner | Escalate to the economic buyer; if none, stop |
| Partial success | Offer a second, narrower pilot only if the gap is fixable |
| Failure | Write the stop report; do not extend |

**Do not extend a failing pilot to avoid the awkward conversation.** An extension
without a change in conditions is a slow no.

---

## 9. Status summary

| Element | State |
|---|---|
| Programme designed | Yes |
| Pilots proposed | **0** |
| Pilots agreed | **0** |
| Pilots run | **0** |
| Success criteria templates | Defined per pilot |
| Pilot agreement template | **Not drafted** |
| DPA template | **Not drafted** |
| Preconditions met | **1 of 10** (security disclosure is possible) |
| Earliest lawful pilot | **Blocked on corpus licence and incorporation** |
