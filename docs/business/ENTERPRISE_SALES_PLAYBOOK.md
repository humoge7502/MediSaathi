# Enterprise Sales Playbook

**Document ID:** BIZ-005
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — no sales conversation has occurred
**Date:** 2026-12-26

> **Nothing in this playbook has been used.** No discovery call, no demo, no
> proposal, no negotiation. It is written so that the first real conversation has a
> disciplined structure, and so that the discipline survives the pressure of
> wanting a deal.

---

## 1. The one rule

> **Sell the documented check, not the intelligence.**

Buyers in Indian healthcare procurement do not buy "AI". They buy a process they
can show an accreditation reviewer, a reduction in a named person's workload, and a
defensible record if something goes wrong. An AI-first pitch signals risk to every
stakeholder in the room.

Every script below is built on that premise.

---

## 2. Segment playbooks

### 2.1 Clinics — owner-operator, 1–3 month cycle

| Element | Detail |
|---|---|
| **Entry point** | The owner/medical director directly. No committee. |
| **First contact goal** | A 45-minute discovery call. Not a demo. |
| **Their trigger** | A recent incident, an accreditation, or a new junior pharmacist |
| **The pitch that works** | "You will have a record that every prescription was checked, and your pharmacist will only see the ones that matter." |
| **The pitch that fails** | Anything about models, accuracy, or AI |
| **Decision** | Single person, budget in-year |
| **Proof required** | A demonstration on their own prescription mix |
| **Trap** | Their pharmacy is often not in the room. Get the pharmacist involved before proposing. |

### 2.2 Mid-sized hospitals — committee-adjacent, 3–6 month cycle

| Element | Detail |
|---|---|
| **Entry point** | Chief Pharmacist (champion) → Medical Superintendent (authority) |
| **First contact goal** | A workflow observation, not a meeting: "can I watch the pharmacy for an hour?" |
| **Their trigger** | NABH accreditation cycle; a medication error; a new quality head |
| **The pitch that works** | "Your pharmacists stop doing a first-pass manual screen and review only flagged cases. Every decision is recorded." |
| **The pitch that fails** | "It's like having an expert always available" — vague, and invites the alert-fatigue objection |
| **Decision** | Chief pharmacist recommends; medical superintendent or COO approves |
| **Proof required** | Measured flag rate on a realistic mix; a reference call |
| **Trap** | The champion cannot approve and the approver does not use it. Sell to both, separately. |

### 2.3 Hospital networks — enterprise, 6–12 month cycle

| Element | Detail |
|---|---|
| **Entry point** | Group clinical governance or CIO; a mid-sized hospital reference is a precondition |
| **Their trigger** | Standardisation mandate across facilities; a group-level incident; a quality programme |
| **The pitch that works** | "Same check, same severity law, same audit trail across every facility — and a group-level view of what was flagged." |
| **The pitch that fails** | A single-site demo. Networks buy consistency, not a tool. |
| **Decision** | Committee: clinical governance, IT, procurement, finance |
| **Proof required** | Multi-facility configuration, SSO, audit export, SLA |
| **Trap** | Multi-facility, SSO and audit export do not exist yet (see gaps below). Do not enter this segment before they do. |

### 2.4 Pharmacy networks — repeatable deployment, 4–8 month cycle

| Element | Detail |
|---|---|
| **Entry point** | Operations head, not clinical |
| **Their trigger** | Scale — they cannot hire a senior pharmacist per branch |
| **The pitch that works** | "Every branch runs the same check, regardless of who is on shift." |
| **The pitch that fails** | Anything clinical. This buyer cares about consistency and cost per branch. |
| **Trap** | Their workflow is dispensing, not prescribing. The screening value is different, and the product may not fit without adaptation. |

### 2.5 Healthcare software vendors — API, 2–5 month cycle

| Element | Detail |
|---|---|
| **Entry point** | CTO or Head of Product |
| **Their trigger** | A customer asking for interaction checking, or a competitor shipping it |
| **The pitch that works** | "Add screening without building a corpus or owning the clinical liability." |
| **The pitch that fails** | A UI demo. They want the API reference and the error contract. |
| **Proof required** | Sandbox, OpenAPI schema, latency figures, versioning policy, uptime |
| **Trap** | Their technical evaluation is fast and unforgiving. A missing API versioning policy ends the conversation. |

### 2.6 International enterprise — 9–18 month cycle

| Element | Detail |
|---|---|
| **Entry point** | Deferred — gated on regulatory position |
| **The honest position** | "We are not able to sell clinically in your market yet. Here is the regulatory work underway and the timeline." |
| **Why say that** | A buyer who discovers an unstated regulatory gap later becomes hostile, and tells others |
| **Not before** | The relevant country assessment in `docs/regulatory/` has a classification and a licence route |

---

## 3. Demo script

Twelve minutes. Deliberately short — a long demo invites feature interrogation and
buries the value.

| Min | What is shown | What is said | What is not said |
|---|---|---|---|
| 0–1 | Nothing. A blank screen and a question. | "Before I show you anything — what happened the last time you caught a medication problem?" | No product claim |
| 1–3 | Three real prescription strings (synthetic, labelled) typed in | "Here are three prescriptions. Tell me what you would flag." | No mention of the engine |
| 3–5 | The same three run through the system | "Here is what it flagged, and here is what it explicitly did *not* check." | No accuracy claim |
| 5–7 | The confirm queue on an ambiguous brand | "It refused to guess. A pharmacist has to resolve this. Here is the record it creates." | No "AI" language |
| 7–9 | The audit trail of that decision | "This is what you show an accreditation reviewer." | No overstatement of what the record proves |
| 9–11 | The limits | "It covers 583 molecules. An interaction outside that is not caught, and the interface says so." | **Never skip this** |
| 11–12 | One question | "If this existed in your pharmacy next month, who would have to agree?" | No pricing unless asked |

### 3.1 Why the limits slide is mandatory

A buyer who later discovers a limitation you did not disclose becomes an adversary.
A buyer who was told upfront becomes a partner in the limitation — and, critically,
**the disclosure is the thing that makes the other claims credible.** Leading with
what the product cannot do is counter-intuitive and is the highest-trust move
available in a twelve-minute demo.

### 3.2 The demo that must never be given

A demo using a real patient's prescription. Even de-identified, it sets a norm that
will eventually produce a breach. Use synthetic strings, clearly labelled.

---

## 4. Discovery questionnaire (structured)

Completed during or immediately after the call. Full interview structure is in
`CUSTOMER_DISCOVERY_PLAN.md`.

| Section | Question | Record |
|---|---|---|
| Scale | Prescriptions per day? Pharmacists on shift? | numbers |
| Process | Who screens today, at what point? | text |
| Incident | Last medication problem caught — what happened? | verbatim |
| Miss | How is a missed problem discovered? | verbatim |
| Workaround | What do you do now, and what does it cost? | text |
| Blocker | Why is this not solved already? | verbatim |
| Trigger | What would make it a priority? | text |
| Authority | Who decides? Who else agrees? | names/roles |
| Budget | Is there an in-year budget line? | yes/no/unknown |
| Cycle | How long from interest to signature? | months |
| Proof | What would you need to see? | text |
| Price | Reaction to the price card | verbatim |

---

## 5. Security and data-processing questionnaires

Enterprise healthcare buyers send these before procurement. The honest answers
matter more than good ones.

### 5.1 Security questionnaire — standard answers

| Question | Honest answer |
|---|---|
| Do you encrypt data at rest? | **Not yet.** Encryption at rest is planned; today it depends on the storage layer. |
| Do you encrypt in transit? | Yes, TLS in deployment. HSTS enforcement is not yet in the application. |
| Do you have MFA? | **No.** Planned. |
| Do you support SSO / OIDC? | **Not yet.** Session-based auth is implemented. |
| How is access controlled? | Role vocabulary exists; authentication is enforced on every patient-data route; tenant isolation is enforced and tested. |
| Do you have an audit log? | Yes, with actor and organisation. Export, integrity chain and retention policy are **not yet** implemented. |
| Do you have SOC 2 / ISO 27001? | **No.** Neither audit has been performed. |
| Where is data hosted? | Deployment-dependent; no residency control exists yet. |
| Do you have a breach notification process? | **No.** |
| Who are your subprocessors? | No vendor inventory exists yet. |

**Why this is written this way.** The gaps are discoverable. A buyer's security team
will find them. Disclosing them first converts a disqualifying surprise into a
credible roadmap conversation — and filters out buyers whose requirements cannot be
met, before either side wastes a quarter.

### 5.2 Data processing questionnaire — standard answers

| Question | Honest answer |
|---|---|
| What personal data do you process? | Patient name, age, sex, declared clinical contexts, prescription text, medication history, caregiver contact details — see `docs/regulatory/PRIVACY_COMPLIANCE_MATRIX.md` §1 |
| Do you process special-category data? | **Yes** — health data |
| Who is the controller? | Depends on deployment model; **not yet determined** (UD-07) |
| Do you have a DPA template? | **No** |
| Do you transfer data across borders? | Not assessed |
| What is your retention policy? | **None exists** |
| Can you delete a patient's data on request? | **Not yet** — no deletion workflow |
| Can you export a patient's data? | **Not yet** |

---

## 6. Procurement checklist

What the buyer's organisation will require, and what the company can supply today.

| Item | Required by | Available |
|---|---|---|
| Company registration certificate | All | **No company incorporated** |
| GST registration | India | **No** |
| Signed MSA | All | Template not drafted |
| DPA | All | **No** |
| Security questionnaire | Most | Answerable honestly (§5.1) |
| Insurance certificate | Hospitals | **No** |
| Reference customers | Networks | **None** |
| Clinical evidence | Clinical committees | **None** — internal tests only |
| Regulatory status statement | All | Can state honestly: not a device, not validated |
| SLA | Networks, vendors | **No** |
| Support terms | All | **No** |

**The first four rows block every sale regardless of product quality.** Company
incorporation is a prerequisite for invoicing, and it has not happened.

---

## 7. Contract review checklist

For qualified legal review — not for the seller to decide.

| Clause | Why it matters here | Position to seek |
|---|---|---|
| **Clinical liability** | The central negotiation | Software advises; the professional decides; vendor does not assume clinical liability. Must be explicit. |
| Limitation of liability | A missed interaction could be catastrophic in theory | Cap at fees paid; **accept that a hospital may refuse this** |
| Indemnity | Mutual or one-way | Mutual, with IP indemnity from vendor |
| Data ownership | The buyer's patient data is theirs | Buyer owns patient data; vendor owns the software and corpus |
| Audit rights | Hospitals often demand | Accept with notice and scope limits |
| SLA and credits | Networks require | Define uptime, exclude force majeure and dependency outages |
| Termination and data return | GDPR/DPDP obligations | Data return in machine-readable form within 30 days |
| Subprocessor approval | Privacy requirement | Require notice and objection right |
| Regulatory change | If the product becomes a device | Right to suspend the affected function pending clearance |

### 7.1 The clause that must not be conceded

**Do not accept a warranty that the software will detect any specific interaction
or prevent any specific harm.** That warranty is uninsurable, unprovable, and would
be breached by the first out-of-corpus pair. The correct position is a warranty
that the software performs as documented — not that it is clinically complete.

---

## 8. Implementation checklist

Per deployment, once a contract exists.

| Step | Owner | Prerequisite |
|---|---|---|
| Organisation created, tenant configured | Engineering | Contract signed |
| Users invited, roles assigned | Engineering + customer | User list |
| Reviewer training delivered | Clinical | Clinical lead appointed |
| Corpus version pinned and recorded | Engineering | — |
| Audit export configured | Engineering | Audit export implemented — **does not exist yet** |
| Escalation and complaint route agreed | Clinical + customer | Incident process — **does not exist yet** |
| Go-live review | Clinical | All above |
| 30-day check-in | Customer success | — |

---

## 9. Customer reference permission template

Used only after a customer has had a successful deployment. **No customer has been
asked, and none has agreed.**

> **Reference permission request**
>
> We would like permission to describe your organisation as a user of MediSaathi in
> the following specific ways. Please indicate which you approve:
>
> - [ ] Name our organisation and sector (e.g. "a 180-bed multi-specialty hospital")
> - [ ] Name our organisation by name
> - [ ] Quote an individual by name and role
> - [ ] Provide a reference call to prospective customers
> - [ ] Allow use in investor materials
> - [ ] Allow use in public marketing
>
> We will not use your name in any form you have not approved, and we will withdraw
> any use within 5 working days of a request to do so.
>
> Signed: ______________  Date: ______________

### 9.1 The rule

**Never name a customer, or imply one, without written permission.** The
permission above is granular because "can we mention you?" produces a vague yes that
later feels like a betrayal when it appears in a pitch deck.

---

## 10. Customer success and renewal

| Stage | Cadence | Focus |
|---|---|---|
| Onboarding (weeks 1–2) | Weekly | Adoption of the review queue; training gaps |
| Early use (weeks 3–8) | Fortnightly | Flag volume; override rate; workflow friction |
| Steady state | Monthly | Usage, escalations, any safety events |
| Pre-renewal (90 days out) | Monthly | Value evidence: flags acted on, time saved, audit records produced |

### 10.1 The renewal conversation that works

Not "here is your invoice". Instead: **"here is what your pharmacists flagged this
year, and here is what happened to each flag."** The audit trail is simultaneously
the product, the proof of value, and the renewal argument.

### 10.2 The churn signal to watch

A declining review-queue resolution rate means pharmacists have stopped engaging
and are clicking through. That is both a churn predictor and a **patient-safety
signal** — the human oversight the product depends on has quietly stopped
happening.

---

## 11. Status summary

| Element | State |
|---|---|
| Playbook written | Yes |
| Sales conversations held | **0** |
| Demos given | **0** |
| Proposals issued | **0** |
| Contracts | **0** |
| Customers | **0** |
| Reference customers | **0** |
| MSA / DPA templates | **Not drafted** |
| Company incorporated | **No** — blocks invoicing |
