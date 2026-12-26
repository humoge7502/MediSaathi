# Investor Targeting

**Document ID:** FIN-005
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — **no investor has been contacted, and no investor
information below has been verified**
**Date:** 2026-12-26

> **Read this before using this document.** Live web retrieval failed during this
> session (`HTTP 402`), so **no investor's current thesis, fund size, cheque size,
> eligibility or application status has been verified.** The categories below
> describe *types* of investor and the questions to ask about each. They are not a
> list of verified targets, and nothing here should be represented as interest,
> eligibility or an open application. Verifying any specific investor is a human
> task requiring current public sources.

---

## 1. What this company can and cannot raise on today

Before targeting, be honest about the stage.

| Investor expectation | Company's position |
|---|---|
| Traction | **None** — zero customers, zero revenue |
| Clinical validation | **None** — internal tests only |
| Regulatory status | **None** — assessment pending |
| Team | **Founder only** — no clinical lead, no CTO committed |
| Product | Working, tested, deployed-able |
| Data rights | **Blocked** — corpus is NonCommercial |
| IP | Not filed |

**The honest framing for a pre-seed conversation:** this is a technical-founder
company with a working engine and an unusually rigorous evidence base, raising to
resolve two specific questions (corpus licence, regulatory class). It is not a
company raising to grow.

---

## 2. Investor categories and what to ask each

| Category | Why they might be relevant | The question that disqualifies fastest |
|---|---|---|
| **Healthcare-focused VC (India)** | Understand clinical workflow, hospital sales cycles, and regulatory reality | "Do you require a 510(k) or CDSCO approval before investing?" |
| **Enterprise SaaS investors** | Understand seat-based ACV, churn, NRR | "What is your ARR and NRR?" — there is none |
| **Deep-tech / technical funds** | Value a deterministic engine and evidence discipline over traction | "Is there a defensible technical moat?" — the answer is "not yet, but here is the plan" |
| **Digital-health / impact investors** | Comfortable with earlier stage and clinical risk | "Who is your clinical lead?" — there is none |
| **Strategic investors (hospital groups, pharmacy chains, EMR vendors)** | Could bring distribution, not just capital | "What commercial commitment are you asking for?" — strategic money often comes with exclusivity strings |
| **Accelerators (health-tech specific)** | Provide structure, mentors, small cheque, credibility | "Do you have a working product?" — yes |
| **Government / grant programmes (India)** | Non-dilutive; health-tech and export-promotion schemes exist | "Are you incorporated?" — **no** |

### 2.1 Grants deserve priority

Non-dilutive capital is strictly better than equity at this stage, and it carries no
valuation anchor that depresses a later round. Indian schemes supporting healthcare
innovation, technology development and export promotion should be researched
**before** the equity round — but each requires an incorporated entity, which is
itself a blocker (H-02 in the human action register).

**No scheme has been verified or applied to.** Eligibility criteria change and must
be checked against the current official notification.

---

## 3. The order of operations

| # | Step | Why this order |
|---|---|---|
| 1 | **Incorporate** | No grant, no cheque, no invoice without it |
| 2 | Resolve corpus licence (or cost the alternative) | Determines whether the business can exist |
| 3 | Obtain the regulatory classification | Determines what is being sold |
| 4 | Appoint a clinical lead (fractional acceptable) | Investors will ask; without it the product cannot be signed off |
| 5 | Run 15+ discovery interviews | Replaces assumptions with evidence |
| 6 | **Then** approach investors | Approaching before step 4 means pitching a plan with no clinical owner |

**Approaching too early is the most common pre-seed error** and it is
unrecoverable with that investor — a pass is usually permanent, and a pass on an
immature story is a pass on the eventual company.

---

## 4. Materials required before the first meeting

| Material | Location | State |
|---|---|---|
| Executive summary | `docs/fundraising/EXECUTIVE_SUMMARY.md` | Written |
| Pitch narrative | `docs/fundraising/INVESTOR_PITCH.md` | Written |
| Financial model | `docs/fundraising/FIVE_YEAR_FINANCIAL_MODEL.md` | Written, assumptions labelled |
| Cap table scenarios | `docs/fundraising/CAP_TABLE_SCENARIOS.md` | Written for a single founder |
| Use of funds | `docs/fundraising/USE_OF_FUNDS.md` | Written |
| Due diligence FAQ | `docs/fundraising/DUE_DILIGENCE_FAQ.md` | Written |
| Data room index | `docs/fundraising/DATA_ROOM_INDEX.md` | Written |
| Technical evidence | `reports/global-platform/` | Written, measured |
| **Demo** | — | Not built |
| **Customer evidence** | — | **None exists** |
| **Clinical evidence** | — | **None exists** |

### 4.1 The materials gap that will be noticed

The pitch deck has no customer logo, no accuracy figure and no clinician quote,
because none exists. Any deck that appears to have them would be fabricated. The
compensating asset is an evidence base most pre-seeds do not have: a measured audit,
a documented licence blocker, and a risk register that names its own weakest control.

**That honesty is the pitch.** A sophisticated health-tech investor has seen a
hundred optimistic decks and can spot an unvalidated accuracy claim instantly.

---

## 5. Outreach drafts

Prepared, not sent. Per the operating rules, no third party is contacted without
explicit human authorisation.

### 5.1 Warm introduction request

> Subject: Introduction request — medication safety infrastructure (pre-seed)
>
> Hi [name],
>
> I am building MediSaathi, a deterministic medication-safety engine for Indian
> hospitals and health-tech vendors. The engine screens prescriptions for
> interactions, contraindications and dose limits, and refuses rather than guessing
> when identity is ambiguous.
>
> I am raising a ₹3 crore pre-seed to resolve two things: a clinical corpus licence
> and the Indian regulatory classification. Until both are settled I cannot lawfully
> sell, which is why the round is scoped to those questions rather than to growth.
>
> Would you be open to an introduction to [investor]? I am happy to send a one-page
> summary first so you can judge whether it is worth their time.
>
> — [founder]

**Why this works:** it states the blocker before the ask. An introducer who
discovers the licence problem after making the introduction does not make a second
one.

### 5.2 Cold approach

> Subject: Pre-seed — medication safety engine, two unknowns left
>
> [Name],
>
> I have a working medication-safety platform: a deterministic engine over 9,660
> interaction pairs and 1,267 contraindication rules, two service tiers, 1,068
> passing tests, and authentication and tenant isolation enforced on every
> patient-data route.
>
> What I do not have is a commercially licensable corpus (the current one is
> NonCommercial) or a regulatory classification. That is what this ₹3 crore round
> buys.
>
> If you fund companies before those questions are answered, I would like 20
> minutes. If you do not, I would rather know now — it saves us both a quarter.
>
> — [founder]

### 5.3 The follow-up that must not be sent

Any message that implies traction, pilot interest, clinical validation, or investor
interest that does not exist. The prohibition list in
`docs/clinical/CLINICAL_EVIDENCE_REGISTER.md` §3 applies to investor communication
exactly as it applies to customer communication.

---

## 6. Verification checklist, per target

Before any specific investor is named in a document or an email, confirm from a
current official source:

| Item | Verified? |
|---|---|
| Fund is actively investing | **No** |
| Cheque size fits ₹2–4 crore | **No** |
| Stage focus includes pre-seed | **No** |
| Sector focus includes healthcare/health-tech | **No** |
| Geographic focus includes India | **No** |
| Application process and current status | **No** |
| Any known conflict with a portfolio company | **No** |

**No row above has been checked for any investor.** Until one is, this document
contains categories, not targets.

---

## 7. Status summary

| Element | State |
|---|---|
| Investor categories identified | Yes — 7 |
| Specific investors verified | **0** |
| Investors contacted | **0** |
| Outreach sent | **0** — requires human authorisation |
| Materials prepared | 7 of 9 (no demo, no customer evidence) |
| Company incorporated | **No** — blocks grants and cheques |
