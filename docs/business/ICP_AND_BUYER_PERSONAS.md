# Ideal Customer Profile and Buyer Personas

**Document ID:** BIZ-003
**Version:** 1.0
**Status:** `BUSINESS ASSUMPTION` — no persona has been validated by a real interview
**Date:** 2026-12-26

> **These personas are constructed, not observed.** They are built from the
> structure of the product and general knowledge of Indian healthcare delivery.
> None has been validated by a conversation with a real buyer. Treat every quote,
> objection and number here as a hypothesis to be tested in discovery, and replace
> this document with what buyers actually say as soon as interviews occur.

---

## 1. Ideal Customer Profile

### 1.1 Primary ICP (India, clinical tier)

| Dimension | Profile | Why it matters |
|---|---|---|
| **Organisation type** | Multi-specialty clinic or mid-sized private hospital | Has a pharmacy function but not an enterprise HIS with built-in screening |
| **Size** | 50–300 beds, or 10–40 prescribers in a clinic group | Big enough to have a pharmacist; small enough that the owner can decide |
| **Pharmacist headcount** | 3–15 | Below 3, no one owns screening; above 15, they already have a system |
| **Prescription volume** | 300–2,000 per day | Enough volume for the pain to be felt daily |
| **Existing tooling** | Paper or basic HIS; screening is manual or absent | A gap to fill, not a system to displace |
| **Accreditation posture** | NABH-accredited or actively pursuing | Accreditation creates documented-process demand — the strongest wedge |
| **Decision structure** | Owner/medical director decides, or a single chief pharmacist champions | Fast cycle; no committee |
| **Geography** | Tier-1 and Tier-2 Indian cities | Pharmacist availability, digital readiness |

### 1.2 Disqualifiers

Recorded because a fast "no" is worth more than a slow "maybe":

- Government hospitals (procurement cycle measured in years; tender-driven).
- Hospitals with an existing enterprise CDS module they are contractually locked to.
- Single-doctor clinics with no pharmacist (no one to use the review queue).
- Any organisation requiring a certified medical device as a precondition.
- Any buyer whose first question is "is this AI?" rather than "what does it catch?"
  — the conversation will not converge.

### 1.3 Secondary ICP (API tier)

| Dimension | Profile |
|---|---|
| Organisation type | Health-tech vendor, EMR/EHR provider, pharmacy platform |
| Size | 10–200 engineers; shipping a product to Indian providers |
| Need | Screening capability without building a clinical corpus or owning clinical liability |
| Decision maker | CTO or Head of Product |
| Trigger | A customer asking for interaction checking, or a competitor shipping it |

---

## 2. Buyer personas

### 2.1 Dr. Meera — Clinic owner / Medical Director

*Constructed persona. Not a real person. No interview has been conducted.*

| Attribute | Detail |
|---|---|
| Role | Owner and practising physician, 12-doctor multi-specialty clinic |
| Age / experience | 40s, 15 years practising |
| What she is accountable for | Revenue, patient satisfaction, staff retention, and — if something goes wrong — her own licence |
| A day | Sees 30–40 patients; reviews the pharmacy's work only when a problem surfaces |
| Current workaround | Trusts the senior pharmacist; no systematic screen |
| What she fears | A patient harmed by a drug interaction, and no record showing the clinic checked |
| What she will not tolerate | Anything that slows her consultation by more than a minute |
| Budget authority | Yes, up to roughly ₹2–5 lakh a year without a partner discussion (**assumption**) |
| Likely objection | "My pharmacist already does this." |
| What would convince her | A demonstration on her own last week's prescriptions showing something the pharmacist missed |

**How to open the conversation:** not with the product. With "walk me through what
happens when a patient is prescribed five medicines here."

### 2.2 Mr. Ramesh — Chief Pharmacist, mid-sized hospital

*Constructed persona.*

| Attribute | Detail |
|---|---|
| Role | Heads a 9-pharmacist department in a 180-bed hospital |
| Accountability | Dispensing accuracy, inventory, staff rostering, and the pharmacy's part in accreditation |
| A day | Splits between the dispensing counter, inventory, and reviewing problem prescriptions |
| Current workaround | Manual screen on new prescriptions, prioritised by instinct; no consistent record |
| What he fears | An accreditation finding on medication management, and being blamed for a missed interaction |
| What he wants | Fewer false alarms, not more alerts. He has been burned by alert-fatigue tools before |
| Budget authority | Recommends; does not approve |
| Likely objection | "The last system we tried flagged everything and my team stopped reading it." |
| What would convince him | A measured flag rate, stratified by severity, on a realistic prescription mix |

**The critical insight:** this persona's dominant emotion is *suspicion of alert
volume*, not enthusiasm for AI. Any demo that leads with capability rather than
precision loses him.

### 2.3 Ms. Anita — Hospital COO / Administrator

*Constructed persona.*

| Attribute | Detail |
|---|---|
| Role | Runs operations; owns the P&L and the accreditation relationship |
| Accountability | Cost per bed, staff productivity, regulatory standing |
| What she cares about | Defensible process and cost, in that order |
| What she does not care about | The model architecture, the corpus size, the technology |
| Budget authority | Yes, within an annual capex/opex plan |
| Likely objection | "What happens when it misses something? Am I more liable for having it?" |
| What would convince her | A clear answer on liability: the system advises, her pharmacists decide, and there is a record proving they did |

**Her objection is the most important one in the whole sales motion.** A buyer who
believes the software *transfers* liability to the vendor will not sign. The
honest answer — the system documents the professional's decision, it does not make
it — is also the commercially correct one.

### 2.4 Mr. Vikram — CTO, health-tech vendor (API tier)

*Constructed persona.*

| Attribute | Detail |
|---|---|
| Role | CTO of a 60-person company shipping an EMR to Indian clinics |
| Accountability | Uptime, integration timeline, and not owning a clinical liability he cannot staff |
| What he needs | A documented API, predictable latency, clear error semantics, and a liability boundary in writing |
| What he will not accept | A demo-only integration; an SLA he cannot hold; an API that changes without notice |
| Decision | Fast, if the technical evaluation passes |
| Likely objection | "If your API is down, my product is down. What is your uptime?" |
| What would convince him | A sandbox, an OpenAPI schema, a versioning policy, and a status page |

**His evaluation is technical, not clinical.** He will not assess whether the
screening is clinically correct — he will assess whether the integration is safe to
depend on. That means latency, error contracts and versioning discipline matter more
than corpus size in this conversation.

---

## 3. Objection handling matrix

Every objection below is expected. The honest answer is given, including where it
is uncomfortable.

| Objection | Honest response | Must not say |
|---|---|---|
| "Is this certified / a medical device?" | "Not yet. We are completing the regulatory assessment. Until then this is a professional reference tool and we will not sell it as a device." | "It's exempt" or "we're in process" implying approval |
| "Is it clinically validated?" | "Not independently. What exists is internal test evidence. Independent validation is planned and not yet done." | Any accuracy percentage — none has been measured |
| "What if it misses something?" | "It will sometimes. The corpus covers 583 molecules, not the whole market. That is precisely why a human reviews every finding and why we show what was not checked." | "It catches everything" |
| "We already have this in our HIS." | "Then the question is whether your pharmacists trust it. Show me your override rate." | Denigrating the incumbent |
| "The last tool flagged everything." | "That is the failure mode we designed against. We have not yet measured our flag rate on real prescriptions — that is the next study." | Quoting an invented precision figure |
| "Who is liable if it's wrong?" | "Your pharmacist decides; we document. That is why the audit trail is the product." | Any statement that the vendor assumes clinical liability |
| "Can it prescribe / adjust doses?" | "No. By design. It never writes a prescription." | Softening this to seem more capable |
| "Can we see the accuracy data?" | "There is none yet. Here is the validation plan and the timeline." | Presenting internal tests as validation |

### 3.1 The rule that governs all of the above

**Never trade a false claim for a signature.** A deal won on an overstatement
becomes a liability when the first missed interaction occurs, and it corrupts the
company's ability to describe itself accurately later. The evidence register
(`docs/clinical/CLINICAL_EVIDENCE_REGISTER.md`) is the authority; if a claim is not
there, it is not said.

---

## 4. Discovery questions

Designed to surface pain, not to pitch. Ordered from context to specifics.

### 4.1 For the clinical buyer

1. Walk me through what happens between a prescriber writing a prescription and the
   patient receiving the medicine.
2. Who checks for interactions today, and at what point?
3. When was the last time a medication problem was caught here? What happened?
4. When one is *missed*, how does the organisation find out?
5. What does your accreditation reviewer ask about medication management?
6. If a pharmacist flags a concern, what record exists of that?
7. How many prescriptions a day, and what proportion get a second look?
8. What would have to be true for you to change how this works?

### 4.2 For the technical buyer

1. What would you need to see to trust an external screening API in your flow?
2. What is your latency budget for this call?
3. What happens in your product today when a dependency is slow or down?
4. Who owns clinical correctness — you, or your clinical advisor?
5. What would make you build this instead of buying it?

### 4.3 The question that disqualifies fastest

**"Who is responsible today when a medication error reaches a patient?"**

If the answer is "the prescriber, and we have no process", there is both pain and a
purchase reason. If the answer is "we have a robust process and a committee", the
product is displacing something that works.

---

## 5. Persona validation status

| Persona | Interviews conducted | Assumptions confirmed | Assumptions invalidated |
|---|---|---|---|
| Clinic owner | **0** | 0 | 0 |
| Chief pharmacist | **0** | 0 | 0 |
| Hospital COO | **0** | 0 | 0 |
| Vendor CTO | **0** | 0 | 0 |

**Zero interviews.** Every statement in this document is inference. It is written
down so that the first ten conversations have something to contradict — a
falsifiable prior is more useful than no prior, provided nobody mistakes it for
knowledge.
