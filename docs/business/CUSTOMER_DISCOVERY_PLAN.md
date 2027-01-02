# Customer Discovery Plan

**Document ID:** BIZ-004
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — **no interview has been conducted**
**Date:** 2026-12-26

> **The plan exists; the discovery has not happened.** Zero customer conversations
> have taken place. This document specifies how to run them, what to record, and
> what decision each result forces — so that the first ten conversations produce
> evidence rather than anecdote.

---

## 1. What discovery is for

Not to validate the product. Discovery exists to answer four questions the
engineering team cannot answer from inside the repository:

1. **Is the pain real and frequent?** Does a medication-safety gap actually cost
   this organisation something, weekly?
2. **Who feels it?** The person who suffers is often not the person who buys.
3. **What do they do instead?** Every organisation has a workaround. If the
   workaround is adequate, there is no purchase.
4. **What would make them switch?** The trigger — an accreditation, an incident, a
   new hire — matters more than the feature list.

### 1.1 What discovery is not for

- Pitching. A pitch contaminates the data: people become polite and stop telling
  you what is wrong.
- Feature requests. Asking "what would you want?" produces a wish list, not a
  purchase reason.
- Confirming the plan. If the interviews only confirm what is already believed, the
  questions were wrong.

---

## 2. Sample plan

| Segment | Target interviews | Rationale |
|---|---|---|
| Clinic owners / medical directors | 10 | Fastest decision; tests the primary ICP |
| Chief pharmacists, mid-sized hospitals | 8 | Owns the workflow; tests whether the pain is theirs |
| Hospital administrators / COOs | 5 | Owns budget; tests the liability objection |
| Health-tech vendor CTOs | 6 | Tests the API thesis |
| **Total** | **29** | Enough to see a pattern; small enough to run in 6 weeks |

### 2.1 Recruitment

| Channel | Expected yield | Note |
|---|---|---|
| Warm introductions via professional network | Highest | The only channel likely to work at zero budget |
| Clinical association events | Medium | Good for pharmacist segment |
| LinkedIn direct outreach | Low (2–5%) | Volume play; keep the message short and specific |
| Existing open-source / repository visibility | Unknown | Some inbound may exist from the public repo |
| Accelerator or incubator network | Medium, once enrolled | Not yet available |

**No outreach has been sent.** Per the operating rules, contacting third parties
requires explicit human authorisation; this plan prepares the material and stops
there.

---

## 3. Interview structure

45 minutes. Four phases, in this order — the order matters because pitching early
destroys the later answers.

### 3.1 Phase 1 — Context (10 min)

No product mention. Establish the current workflow.

1. Walk me through what happens between a prescription being written and the
   patient getting the medicine.
2. Who touches it, and in what order?
3. How many prescriptions a day, and how does that vary?

### 3.2 Phase 2 — Pain (15 min)

The core of the interview. Past events, never hypotheticals.

4. When was the last time a medication problem was caught here? Tell me what
   happened, start to finish.
5. When one is *missed*, how does the organisation find out?
6. What did that cost — time, money, reputation, a patient?
7. What happens today if a pharmacist is unsure about an interaction?
8. How often does that happen — daily, weekly, monthly?

**The discipline:** ask for a specific past event. "Would it be useful if…" yields
a polite yes and no information. "Tell me about the last time" yields behaviour.

### 3.3 Phase 3 — Workaround (10 min)

9. What do you do about this today?
10. What does that cost you in time?
11. Why haven't you solved it already? *(This question is the most revealing in the
    whole interview. The answer is usually budget, priority, or "we didn't know
    there was a tool".)*

### 3.4 Phase 4 — Trigger and price (10 min)

Only now, and only if phases 1–3 surfaced real pain.

12. What would have to happen for this to become a priority?
13. Who else would need to agree?
14. At ₹X per seat per month, would that be a budget conversation you could have?
    *(Price card, not a question about value. Watch the reaction, not the words.)*

---

## 4. What to record

Every interview produces a record with these fields. Nothing is recorded from
memory after the call.

| Field | Why |
|---|---|
| Date, role, organisation type, size | Segment validity |
| Prescription volume | Fit with ICP |
| Current screening process | Baseline |
| Last incident described (verbatim) | The pain evidence |
| Workaround and its cost | The displacement case |
| Why unsolved | The real blocker |
| Trigger | The buying event |
| Budget authority and cycle | Sales motion |
| Reaction to price card | Pricing signal |
| Verbatim quotes (2–3) | Later marketing language must come from here, not invention |
| **Would they take a second call?** | The strongest single signal of genuine interest |

### 4.1 The record that matters most

**"Would they take a second call?"** is a better predictor than any positive
statement in the meeting. Enthusiasm is free; a calendar slot is not.

---

## 5. Decision rules, written before the interviews

Fixed in advance so the result cannot be rationalised afterwards.

| Finding | Decision |
|---|---|
| ≥6 of 10 clinic owners describe an incident in the last 6 months | Pain is real → proceed to design-partner recruitment |
| ≤3 of 10 describe one | Pain is theoretical → re-examine the segment before building |
| Chief pharmacists name alert fatigue as their first objection in ≥5 of 8 | Flag-volume measurement (Study P-3) becomes the top product priority, ahead of any feature |
| Administrators raise liability in ≥3 of 5 | The audit-trail positioning becomes the primary message, not the safety check |
| ≥2 vendor CTOs accept a technical evaluation | API tier is viable → build the sandbox and OpenAPI schema |
| Median price reaction is "too expensive" at the low tier | Cost base must be re-examined — likely the corpus licensing cost is fatal at Indian price points |
| Fewer than 15 interviews completed in 8 weeks | The channel is wrong, not the product — change recruitment before changing anything else |

---

## 6. Anti-patterns to avoid

| Anti-pattern | Why it destroys the data |
|---|---|
| Demo during discovery | Converts the interview into a sales call; the buyer stops criticising |
| Asking "would you use this?" | Hypothetical; everyone says yes |
| Talking more than 20% of the time | The interview measures the founder's pitch, not the buyer's pain |
| Interviewing only people who already said yes | Survivorship bias; the "no" interviews carry the information |
| Recording only confirmations | The disconfirming quotes are the valuable ones |
| Interviewing one persona only | The buyer and the user are usually different people |

---

## 7. Ethics and data handling

Discovery involves no patient data and no identifiable health information. The
discipline still applies:

1. Do not ask for patient examples with identifiers.
2. Do not record calls without consent.
3. Do not name an organisation in investor material without written permission
   (template in `docs/business/ENTERPRISE_SALES_PLAYBOOK.md` §9).
4. Keep interview notes in the data room, not in a personal notebook.

---

## 8. Pipeline template (CRM-ready)

The fields required for every prospective customer, per the operating rules. **No
row is populated** — this is the schema, not a pipeline.

| Field | Type | Note |
|---|---|---|
| Organisation name | text | |
| Segment | enum | clinic / hospital / network / pharmacy / vendor / EMR / partner |
| Location | text | City, state |
| Size | number | Beds or prescribers |
| Problem statement | text | In their words, from the interview |
| Buyer | text | Name and role of the economic buyer |
| User | text | Name and role of the daily user |
| Existing workflow | text | What they do today |
| Pain severity | 1–5 | Judged from the incident described |
| Integration requirement | text | HIS, EMR, none |
| Security requirement | text | Questionnaire, certification demand |
| Budget hypothesis | currency | From the price-card reaction |
| Procurement cycle | months | Stated or inferred |
| Pilot success criteria | text | What they would measure |
| Status | enum | prospect / interviewed / evaluating / pilot / contracted / lost |
| Next action | text + date | |
| Second-call accepted | boolean | The strongest interest signal |

### 8.1 The field that must never be fabricated

**Status.** A pipeline with an invented "pilot" row is worse than an empty one,
because it will be read by an investor as evidence. The register is empty and must
stay honestly empty until a real conversation occurs.

---

## 9. Status summary

| Element | State |
|---|---|
| Plan written | Yes |
| Interviews conducted | **0 of 29** |
| Outreach sent | **0** — requires human authorisation |
| Personas validated | **0 of 4** |
| Pipeline rows | **0** |
| Decision rules fixed | Yes |
