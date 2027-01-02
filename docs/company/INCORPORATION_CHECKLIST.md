# Incorporation Checklist

**Document ID:** CO-001
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` · `HUMAN_APPROVAL_REQUIRED` — **no company has been incorporated**
**Date:** 2026-12-26

> **Nothing on this checklist has been done.** No entity exists, no name has been
> reserved, no PAN or GST has been obtained, and no bank account has been opened.
> This is a preparation document for a company secretary and a chartered accountant,
> and a sequencing guide for the founder.

---

## 1. Why incorporation is on the critical path

Three things are blocked until an entity exists, and each of them blocks something
else:

| Blocked | Blocks | Consequence |
|---|---|---|
| Invoicing | Any revenue, any paid pilot | Cannot accept money |
| Bank account | Any investment | Cannot receive a cheque |
| Legal identity | Grants, contracts, employment, IP assignment | Cannot apply, sign, hire, or own |

**Incorporation is the first item on the critical path in
`reports/global-platform/HUMAN_ACTION_REGISTER.md` for this reason.** It is also the
cheapest item: tens of thousands of rupees against the lakhs that follow.

---

## 2. Decision required *before* filing

### 2.1 Structure (UD-02)

**Do not file until this is decided.** A structure change after the first funding
round is materially more expensive than one made before incorporation.

| Structure | When it is right | Cost now | Cost if changed later |
|---|---|---|---|
| **India Pvt Ltd only** | India-only business for 3+ years | Lowest | Low |
| **India Pvt Ltd + Singapore holdco** | Global SaaS, ASEAN expansion, international investors | Moderate | High — FEMA, valuation, tax |
| **India Pvt Ltd + US holdco** | US-first go-to-market, US investors | High | Highest |

Given the stated ambition — a large international company raising from the earliest
possible point — the decision should at minimum be taken with international investors
in mind, even if the structure chosen is initially India-only.

**Professional required:** company secretary plus cross-border tax counsel. This is
not a decision to make from a document.

### 2.2 Other pre-filing decisions

| Decision | Options | Impact |
|---|---|---|
| Company name | Must not conflict with an existing mark | Trademark search before reservation |
| Authorised capital | Modest at incorporation; increase at first round | Higher authorised capital costs more stamp duty |
| Founder shareholding | Single founder 100%, or split with co-founders | Determines the cap table permanently |
| ESOP pool at incorporation | 10% is common | Creating it later dilutes the founder retrospectively |
| Registered office | Can be the founder's address initially | Affects state of registration and compliance |
| Directors | Minimum two for a private limited company in India | A second director is required — often a family member or advisor initially |

**The director requirement is the item most often forgotten.** An Indian private
limited company needs at least two directors. That is a real constraint on a
single-founder company and should be resolved before filing.

---

## 3. Filing sequence

| # | Step | Who | Output | Status |
|---|---|---|---|---|
| 1 | Decide structure (UD-02) | Founder + counsel | Written decision | **Not done** |
| 2 | Trademark search for the name | Attorney | Search report | **Not done** |
| 3 | Reserve name (RUN/SPICe+ Part A) | CS | Name approval | **Not done** |
| 4 | Obtain DSC for directors | Directors | Digital signature certificates | **Not done** |
| 5 | Draft MOA and AOA | CS | Constitutional documents | **Not done** |
| 6 | File SPICe+ Part B with AGILE-PRO | CS | Certificate of incorporation, PAN, TAN | **Not done** |
| 7 | Open bank account | Directors | Current account | **Not done** |
| 8 | GST registration | CA | GSTIN | **Not done** |
| 9 | Professional tax registration | CA | PT registration | **Not done** |
| 10 | Shops and establishments registration | CA | State registration | **Not done** |
| 11 | First board meeting; appoint auditor | Directors | Board resolutions; auditor appointed | **Not done** |
| 12 | Issue share certificates | CS | Share certificates | **Not done** |
| 13 | Founder agreements and IP assignment | Counsel | Signed agreements | **Not done** |
| 14 | ESOP scheme adoption (if at incorporation) | CS + counsel | Scheme document; pool reserved | **Not done** |
| 15 | Statutory registers opened | CS | Register of members, directors | **Not done** |

**Steps 13 and 14 are the ones most often deferred and most expensive to defer.**
IP assignment after a funding round requires a valuation and can create a taxable
event; an ESOP pool created later dilutes the founder rather than being carved out
at the start.

---

## 4. Documents to have ready

| Document | Owner | Status |
|---|---|---|
| Founder identity and address proof | Founder | Presumed available |
| Registered office proof (rent agreement or ownership) | Founder | **Not prepared** |
| Photographs, DSC applications | Directors | **Not prepared** |
| MOA objects clause | CS | **Not drafted** — must cover software, healthcare IT, and licensing |
| AOA with reserved matters | CS + counsel | **Not drafted** — see `BOARD_GOVERNANCE.md` |
| Founder agreement | Counsel | **Checklist only** — `FOUNDER_AGREEMENT_CHECKLIST.md` |
| IP assignment deed | Counsel | **Not drafted** |
| ESOP scheme | CS + counsel | **Not drafted** |

### 4.1 The MOA objects clause matters more than it looks

The objects clause determines what the company is legally permitted to do. A clause
that covers "software development" but not "licensing of clinical content" or
"healthcare information services" can require a later alteration — which is a
special resolution, a filing, and a delay at exactly the wrong moment.

**Draft it broadly enough for the intended business, and have counsel confirm it
covers clinical content licensing and software-as-a-service.**

---

## 5. Post-incorporation compliance calendar

| Obligation | Frequency | Owner |
|---|---|---|
| Board meeting | At least once per quarter | CS |
| Annual general meeting | Annually | CS |
| Annual return (MGT-7) | Annually | CS |
| Financial statements (AOC-4) | Annually | CA |
| Tax return | Annually | CA |
| GST returns | Monthly or quarterly | CA |
| TDS returns | Quarterly | CA |
| Statutory audit | Annually | Auditor |
| DIR-3 KYC for directors | Annually | Directors |
| ESOP register maintenance | Ongoing | CS |

**Non-compliance here is not merely administrative.** A company with unfiled returns
cannot raise a round, cannot be acquired cleanly, and will fail legal due diligence —
which is exactly the moment the founder most needs the company to be clean.

---

## 6. What must be true before the first rupee is invoiced

| Requirement | Status |
|---|---|
| Certificate of incorporation | **No** |
| PAN and TAN | **No** |
| Bank account | **No** |
| GST registration | **No** |
| Signed MSA template | **No** |
| Signed DPA template | **No** |
| Product liability insurance | **No** |
| Corpus licence permitting commercial use | **No** — the blocker that outranks all of these |

**The last row means that even a fully incorporated company cannot lawfully invoice
for the current product.** Incorporation is necessary and not sufficient.

---

## 7. Estimated cost and timeline

`BUSINESS ASSUMPTION` — indicative only; actual costs depend on jurisdiction,
authorised capital and professional fees.

| Item | Indicative cost (₹) | Timeline |
|---|---|---|
| Name reservation and incorporation (government fees) | 8,000–20,000 | 7–15 days |
| Company secretary | 15,000–40,000 | — |
| Chartered accountant (setup) | 10,000–25,000 | — |
| Trademark search and filing (one class) | 10,000–25,000 | Filing; registration 12–18 months |
| Founder agreements and IP assignment (counsel) | 40,000–100,000 | 2–3 weeks |
| GST and other registrations | 5,000–15,000 | 1–2 weeks |
| **Total** | **₹88,000–2,25,000** | **4–8 weeks end to end** |

**Four to eight weeks** is the realistic end-to-end timeline once the structure is
decided. That delay sits at the front of every other plan and should be started
before it feels urgent.

---

## 8. Status summary

| Item | State |
|---|---|
| Structure decided | **No** — UD-02 |
| Name reserved | **No** |
| Incorporated | **No** |
| PAN / TAN / GST | **No** |
| Bank account | **No** |
| Founder agreements | **No** |
| IP assigned | **No** |
| ESOP pool | **No** |
| Second director identified | **No** — a hard requirement in India |
| Compliance calendar operating | **No** |
