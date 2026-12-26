# Singapore — Regulatory Assessment (Provisional)

**Document ID:** REG-SG-001
**Version:** 0.1 — **PROVISIONAL, SOURCES UNVERIFIED AT DATE OF WRITING**
**Status:** `DOCUMENTED_ONLY` · `REGULATORY_ASSESSMENT_PENDING` · `HUMAN_APPROVAL_REQUIRED`
**Date:** 2026-12-26
**Author:** founding engineering function (not a qualified regulatory professional)

> **Verification warning.** Live retrieval failed during this session
> (`HTTP 402`; see `reports/global-platform/REGULATORY_RESEARCH_LOG.md` §1). No
> URL was opened and confirmed; no document version or section number was
> invented. Briefing for a Singapore regulatory agent, not legal advice.

---

## 1. Why Singapore is third

Singapore is third in the commercial sequence for reasons that are strategic
rather than regulatory: it is a compact, English-language, digitally mature
health system with a single regulator and a well-documented device registration
route. It is a realistic first **international** market after India, and a
credible regional base for later ASEAN expansion.

The regulatory burden is generally lighter than the EU's for lower-risk devices,
which makes it a sensible place to first exercise a QMS internationally — but
"lighter" is not "absent", and the classification question is the same question.

---

## 2. The instruments that plausibly apply

| Instrument | Why it may apply | Status |
|---|---|---|
| **Health Products Act 2007** | The principal statute for health products, including medical devices | To verify |
| **Health Products (Medical Devices) Regulations** | The registration and conformity requirements for devices | To verify current version |
| **HSA guidance on medical device registration and on software/SaMD** | The operative interpretive guidance, including risk classification rules (Classes A–D) | To verify |
| **ABPI / regional guidance on AI in health** | HSA has published guidance on AI in healthcare; applicability to F-12 to be confirmed | To verify |
| **PDPA 2012** (Personal Data Protection Act), as amended | Governs personal data; health data obligations and the mandatory data-breach notification regime apply | To verify |
| **ISO 13485** | Accepted as the QMS standard | To verify |

**Structural note.** Singapore's device risk classes (A, B, C, D) correspond
roughly to low, low-moderate, moderate-high and high risk. Class A devices are
generally exempt from registration but the manufacturer must still hold the
conformity evidence. Which class this platform falls in determines whether the
first Singapore move is "register" or "document and proceed".

---

## 3. Function-level provisional view

| Function | Provisional hypothesis | Confidence |
|---|---|---|
| F-01 Formulary lookup | Likely Class A or outside | Low–moderate |
| F-02 Extraction | Ancillary | Low |
| F-03 Identity resolution | Ancillary, safety-bearing | Low |
| F-04 Interaction screening | **Likely Class B or C** | Low |
| F-05 Contraindication screening | **Likely Class B or C** | Low |
| F-06 Duplicate detection | Likely Class B | Low |
| F-07 Dose-limit check | Likely Class B or C | Low |
| F-08 Reconciliation | Likely Class B | Low |
| F-09 Review queue | Part of the device | Low |
| F-10 Adherence | Likely Class A or outside | Low |
| F-11 Escalation | Likely Class A or outside | Low |
| F-12 Copilot | **Class unclear; HSA AI guidance relevant** | Very low |
| F-13/F-14 | Likely Class A or outside | Low–moderate |

**The class boundary that matters.** If F-04/F-05 land in Class B, registration is
a documentation exercise against a recognised QMS. If they land in Class C, an
abridged or full evaluation route applies, with clinical evidence expectations
closer to the EU's. The difference in cost and time is large enough that the
class must be established before any Singapore commitment is made.

---

## 4. PDPA posture

| Obligation | Current state | Gap |
|---|---|---|
| Consent / notification obligation | Not implemented as a consent artefact | No consent record |
| Purpose limitation | Purposes not formally recorded | Organisational |
| Access and correction rights | Not implemented | Technical gap |
| Data breach notification (mandatory) | No process | Organisational |
| Data protection officer appointment | Not made | Organisational |
| Cross-border transfer conditions | Not assessed | Blocks non-SG hosting |
| Retention limitation | No retention policy | Technical gap (SEC-009) |

**Do not claim PDPA compliance.**

---

## 5. What would have to be true before a lawful Singapore clinical deployment

1. **Risk classification confirmed** against the HSA medical device regulations
   and current software guidance, by a Singapore regulatory agent.
2. **Registration route determined** — whether the class requires registration
   before supply.
3. **QMS in place** to the standard HSA recognises.
4. **Conformity evidence** assembled, including the controlled data supply that
   the current corpus licence prevents.
5. **Clinical evidence** sized to the class.
6. **PDPA programme** — consent/notification, DPO, breach process, transfer
   conditions.
7. **Local representative** appointed if the manufacturer is outside Singapore.
8. **Post-market obligations** understood for the class.

---

## 6. Unresolved questions

| # | Question |
|---|---|
| Q-SG-1 | What risk class does the F-04/F-05 set fall into under the HSA rules? |
| Q-SG-2 | Does that class require registration before supply, or is Class A exemption available for part of the product? |
| Q-SG-3 | What does current HSA AI-in-healthcare guidance require of F-12? |
| Q-SG-4 | Is a local representative required at pilot stage or only at registration? |
| Q-SG-5 | What are the registration fees and review timelines at the class determined? |
| Q-SG-6 | Does PDPA require a DPO for this processing, and what are the cross-border transfer conditions for health data? |
| Q-SG-7 | Are there public-sector procurement requirements (e.g. for SingHealth/NEHR integration) beyond HSA registration? |
| Q-SG-8 | What post-market reporting applies at the determined class? |

---

## 7. Status summary

| Item | State |
|---|---|
| Instruments identified | Yes — 6, §2 |
| Verified against source | **No** |
| Classification | **No** |
| Registration route | **Not determined** |
| QMS in place | **No** |
| Clinical evidence | **No** |
| PDPA programme | **No** |
| Lawful to deploy clinically in Singapore today | **No** |

`REGULATORY_ASSESSMENT_PENDING`. `HUMAN_APPROVAL_REQUIRED`.
