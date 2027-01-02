# Business Model

**Document ID:** BIZ-001
**Version:** 1.0
**Status:** `BUSINESS ASSUMPTION` — no customer, contract, pilot or revenue exists
**Date:** 2026-12-26

> **Every figure and segment in this document is an assumption.** No customer has
> been contacted, no pilot has been agreed, no price has been quoted, and no
> revenue has been earned. The repository contains no CRM records and no contracts.
> Where this document states a number, it is a planning hypothesis to be tested,
> not a forecast with evidence behind it.

---

## 1. What is actually being sold

MediSaathi sells **a safety check that a professional can defend afterwards**. Not
"AI for healthcare", not a chatbot. The purchasable value is:

1. **A reduced chance of a missed medication risk** in a workflow that currently
   relies on individual vigilance.
2. **A defensible record** of what was checked, by whom, and what was found —
   which is what an inspection, an accreditation review, or a negligence claim
   turns on.
3. **Time returned to a pharmacist** who currently performs the check manually.

Point 2 is the commercially underrated one. Hospitals buy audit trails more readily
than they buy intelligence, because the audit trail is what protects them.

### 1.1 What is explicitly not being sold

- Not a diagnostic system.
- Not a prescribing system.
- Not a replacement for a pharmacist.
- Not a certified medical device (see `docs/regulatory/`).
- Not clinically validated (see `docs/clinical/CLINICAL_EVIDENCE_REGISTER.md`).

Any sales conversation that drifts toward these framings is a misrepresentation
and must be corrected in the room.

---

## 2. The four revenue lines

| Line | What it is | Buyer | Recurring? |
|---|---|---|---|
| **MediSaathi Clinical** | Per-seat SaaS for pharmacist and clinician review workflow | Hospital, clinic, pharmacy chain | Yes — subscription |
| **MediSaathi Intelligence API** | Metered API for identity, screening, reconciliation | Health-tech vendors, EMR/EHR providers | Yes — usage + platform fee |
| **MediSaathi Enterprise** | Organisation management, multi-facility, audit export, entitlements | Hospital networks, chains | Yes — contract |
| **MediSaathi Research** | Governed evaluation environment, dataset registry, annotation | Pharma, CROs, academic partners | Partly — licence + services |

### 2.1 Why four lines and not one

The same engine serves a pharmacist's screen and a vendor's API call. Building
them as separate products would duplicate the safety plane — the one asset that
must not fork. But they have genuinely different buyers, price points and
procurement cycles, so they need separate packaging.

**The shared asset is the engine and the corpus. The differentiated layer is
packaging, entitlement and workflow.**

---

## 3. Customer segments, in priority order

Ordered by (a) pain severity, (b) procurement speed, (c) fit with current
capability. This ordering is a hypothesis and must be tested by discovery
interviews before any engineering investment is committed to a segment.

| # | Segment | Why first | Assumed buyer | Assumed cycle |
|---|---|---|---|---|
| 1 | **Multi-specialty clinics (India)** | Highest volume of prescriptions per pharmacist; least tooling; fastest decision (owner-operator) | Clinic owner / medical director | 1–3 months |
| 2 | **Mid-sized hospitals (India)** | Have a pharmacy department with a named head; accreditation pressure creates urgency | Chief Pharmacist / Medical Superintendent | 3–6 months |
| 3 | **Pharmacy networks (India)** | Repeatable per-branch deployment; strong unit economics if the workflow fits | Operations head | 4–8 months |
| 4 | **Healthcare software vendors** | API sale; no workflow change needed on their side; fastest technical integration | CTO / Head of Product | 2–5 months |
| 5 | **Hospital networks (India)** | Largest contract value; slowest cycle; requires the mid-sized reference first | Group CIO / Clinical Governance | 6–12 months |
| 6 | **EMR/EHR providers** | Strategic; large reach; integration-heavy; often builds rather than buys | VP Partnerships | 6–12 months |
| 7 | **International (UK, Singapore)** | Higher price point; requires regulatory position that does not exist yet | Varies | 9–18 months |

### 3.1 The sequencing logic

Segment 1 and 4 are the pragmatic first targets: one has the fastest decision, the
other the fastest integration. Segment 2 provides the reference logo that unlocks
5. Segment 7 is gated on regulatory work that is not complete — pursuing it now
would consume sales capacity on deals that cannot close.

---

## 4. Value proposition, per segment

The generic "AI medication safety" pitch fails in every one of these rooms. What
works is a specific workflow claim with a measurable unit.

| Segment | The claim that lands | What must be true to make it |
|---|---|---|
| Clinic | "Every prescription gets a documented safety check before the patient leaves, and you have a record of it." | The check must take under 60 seconds |
| Hospital pharmacy | "Your pharmacists stop doing the first-pass screen manually and only review what the system flags." | Flag volume must be low enough to be credible |
| Pharmacy network | "Same check, every branch, every shift — not dependent on who is on duty." | Central configuration, per-branch reporting |
| Software vendor | "Add medication screening without building a clinical corpus or owning the liability." | API latency, uptime, and a clear liability split |

**Every claim above is currently unproven.** The flag-volume claim in particular
depends on a false-positive rate that has never been measured (Study B, not run).

---

## 5. Unit economics — the assumptions

All figures are **planning assumptions**, in INR, to be replaced with observed
values after the first ten customers.

### 5.1 Clinical tier

| Assumption | Value | Basis |
|---|---|---|
| Price per pharmacist seat / month | ₹1,500–3,000 | Anchored to Indian SaaS norms for clinical tools; **untested** |
| Price per prescriber seat / month | ₹500–1,000 | Lower value per seat; **untested** |
| Seats per mid-sized hospital | 8–20 pharmacists, 30–80 prescribers | **Assumption** |
| Annual contract value, mid-sized hospital | ₹3–8 lakh | Derived from the above |
| Gross margin | 75–85% | Cloud + support only; corpus cost excluded until licensed |
| CAC, clinic | ₹15,000–40,000 | Founder-led sales; **assumption** |
| CAC, hospital | ₹1.5–4 lakh | Longer cycle, more stakeholders; **assumption** |
| Payback period | 8–18 months | Derived |

### 5.2 API tier

| Assumption | Value | Basis |
|---|---|---|
| Platform fee / month | ₹25,000–75,000 | Minimum commitment; **untested** |
| Price per screening call | ₹0.50–2.00 | Anchored below the cost of a manual check; **untested** |
| Typical volume, mid-size vendor | 50k–500k calls/month | **Assumption** |
| Gross margin | 80–90% | Marginal cost is compute |

### 5.3 The cost line that changes everything

**Corpus licensing is not in these margins.** Until the data-licence question in
`docs/data/DATA_LICENSING_REGISTER.md` is resolved, gross margin is not merely
unknown — it could be negative at any price. A commercial DDI database licence can
run to tens of lakhs per year, which at a ₹3–8 lakh ACV would consume most of a
single hospital's revenue.

**This is the single most important unknown in the business model.** Every margin
figure above is provisional until it is priced.

---

## 6. Go-to-market shape

| Phase | Motion | Evidence required to advance |
|---|---|---|
| 0 — Discovery | 20–30 problem interviews, no product demo | Confirmed pain severity and current workaround |
| 1 — Design partners | 2–3 clinics/hospitals using it under a written evaluation agreement, no fee | Observed workflow fit; measured flag volume |
| 2 — Paid pilots | 3–5 paid pilots at a reduced rate | Signed agreements; success criteria met |
| 3 — First contracts | 5–10 paying customers at list price | Repeatable sales motion; reference logos |
| 4 — Scale | Segment expansion + API channel | CAC payback under 18 months |

**Nothing in phases 2–4 can begin before the licensing question is resolved**,
because selling a paid pilot on a NonCommercial corpus is the exact use the licence
forbids.

---

## 7. Competitive position

The honest framing: the company is not first, not unique in capability, and does
not yet have a defensible moat.

| Competitor class | What they have | What MediSaathi has |
|---|---|---|
| Established drug databases (commercial DDI providers) | Comprehensive curated corpora, decades of provenance, regulatory acceptance | A working deterministic engine, no licensed corpus |
| Hospital information systems | Distribution and workflow ownership | A better safety plane, no distribution |
| Other AI medication startups | Funding and speed | A genuinely deterministic architecture and an unusually honest evidence base |
| Free reference apps | Ubiquity | Structured output and audit trail |

### 7.1 The defensible position, if it can be built

Not the corpus — that is licensed by competitors too. The defensible asset is:

1. **The governed rule registry** (not built) — versioned, clinically signed,
   auditable rules are hard to replicate and are what a regulator wants to see.
2. **The evidence infrastructure** (partly built) — frozen evaluation, annotation
   provenance, measured performance. A competitor can copy a feature; copying a
   validated evidence base takes years.
3. **The audit trail as a product** (partly built) — the defensibility argument
   above.

**None of the three is complete.** The claim that any of them is a moat today would
be false.

---

## 8. Risks that could invalidate the model

| Risk | Impact | Mitigation |
|---|---|---|
| Corpus licence cannot be obtained at viable cost | Business model fails | Option D: author the corpus in-house (12+ months) |
| Regulatory classification requires class III | Cost and timeline multiply | Scope the product to exclude the regulated function set; accept narrower value |
| Buyers will not pay for advisory screening | No revenue | Discovery interviews before building further |
| A competitor bundles screening free into an EMR | Price collapses | Sell the audit trail and evidence, not the check |
| A safety incident damages trust irreversibly | Existential | Governance, disclosure, incident process |

---

## 9. Status summary

| Element | State |
|---|---|
| Revenue model defined | Assumption |
| Pricing | Hypothesis, untested |
| Customer segments | Hypothesis, untested |
| Unit economics | Derived from assumptions; corpus cost excluded |
| Validation of demand | **None** — no interviews conducted |
| Customers | **None** |
| Revenue | **Zero** |
| Commitments | **None** |
