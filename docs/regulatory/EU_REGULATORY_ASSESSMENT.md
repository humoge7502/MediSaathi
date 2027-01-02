# European Union — Regulatory Assessment (Provisional)

**Document ID:** REG-EU-001
**Version:** 0.1 — **PROVISIONAL, SOURCES UNVERIFIED AT DATE OF WRITING**
**Status:** `DOCUMENTED_ONLY` · `REGULATORY_ASSESSMENT_PENDING` · `HUMAN_APPROVAL_REQUIRED`
**Date:** 2026-12-26
**Author:** founding engineering function (not a qualified regulatory professional)

> **Verification warning.** Live retrieval failed during this session
> (`HTTP 402`; see `reports/global-platform/REGULATORY_RESEARCH_LOG.md` §1). No
> URL was opened and confirmed; no document version or section number was
> invented. Briefing for an EU MDR consultant, not legal advice.

---

## 1. The instrument that decides everything: MDR Rule 11

Regulation (EU) 2017/745 on medical devices (MDR) governs. Software is a medical
device where it is intended for a medical purpose. **Rule 11 of Annex VIII** is
the provision that specifically addresses software and is the single most
important clause for this product.

As commonly summarised: software intended to provide information which is used to
take decisions with **diagnostic or therapeutic** purposes is classified as
**class IIa**, unless the decision may cause **death or an irreversible
deterioration** of a person's health, in which case it is **class III**; software
intended to monitor physiological processes is class IIa unless monitoring is of
vital physiological processes where deterioration could result in immediate
danger, in which case class IIb. Software intended for a **non-medical purpose**
— including simple search of a database — falls outside the Regulation.

**The consequence for this platform is severe and must not be softened.** A drug
interaction checker whose output is used to decide whether to prescribe is
software providing information used to take therapeutic decisions. If a missed
interaction (for example a contraindicated combination in a patient with a
relevant condition) could cause death or irreversible deterioration, Rule 11's
default runs toward the higher class, not the lower one. Any product document
that says "we are probably class IIa" without engaging with the death/
irreversible-deterioration limb is not a serious analysis.

This is why MDCG guidance on qualification and classification exists, and why a
notified-body-experienced consultant is required rather than optional.

---

## 2. The instruments that plausibly apply

| Instrument | Why it may apply | Status |
|---|---|---|
| **Regulation (EU) 2017/745 (MDR)**, Annex VIII Rule 11 | Qualification and classification of the software | To verify |
| **MDCG guidance documents on software qualification and classification** | Interpretive guidance that notified bodies apply in practice | To verify — several documents; exact numbers not asserted here |
| **Regulation (EU) 2017/746 (IVDR)** | Not applicable — product is not an in-vitro diagnostic | `NOT_APPLICABLE` subject to confirmation |
| **GDPR (Regulation (EU) 2016/679)** | Health data is a special category (Art. 9); requires explicit consent or another Art. 9(2) basis, plus Art. 32 security | To verify per deployment |
| **ISO 13485:2016** (harmonised) | QMS for device manufacturers | To verify current harmonisation status |
| **ISO 14971:2019** (harmonised) | Risk management for medical devices | To verify |
| **IEC 62304** (harmonised) | Medical device software lifecycle | To verify |
| **IEC 62366-1** | Usability engineering | To verify |
| **AI Act (Regulation (EU) 2024/1689)** | A clinical decision-support AI system may be high-risk; obligations are phased | To verify applicability and timing |

**AI Act note.** The EU AI Act adds a second, parallel regime for AI systems.
A copilot that explains clinical findings is plausibly an AI system in a
high-risk health context, which would impose obligations beyond MDR (risk
management, data governance, logging, human oversight, transparency, accuracy,
robustness). The interaction between MDR and the AI Act for the same product is
not something this document can resolve, and it materially affects the cost of
EU entry.

---

## 3. Function-level provisional view

| Function | Provisional hypothesis under Rule 11 | Confidence |
|---|---|---|
| F-01 Formulary lookup | Outside — "simple search of a database" carve-out may apply | Low–moderate |
| F-02 Extraction | Ancillary to the regulated function; not separately classified | Low |
| F-03 Identity resolution | Ancillary; but its errors drive regulated output | Low |
| F-04 Interaction screening | **In scope** — therapeutic decision support | Moderate |
| F-05 Contraindication screening | **In scope** — patient-specific therapeutic decision support | Moderate |
| F-06 Duplicate detection | **In scope** | Low–moderate |
| F-07 Dose-limit check | **In scope** where it bears on a prescribing decision | Low–moderate |
| F-08 Reconciliation | **In scope** — therapeutic decision support | Low |
| F-09 Review queue | Part of the device's human-factors design | Low |
| F-10 Adherence | Possibly outside — not diagnostic or therapeutic | Low |
| F-11 Escalation | Possibly outside | Low |
| F-12 Copilot | **In scope, and additionally an AI Act question** | Very low |
| F-13/F-14 | Likely outside | Low–moderate |

### 3.1 The class question, stated honestly

If F-04/F-05 are class IIa, the route is a **notified body** conformity
assessment with a QMS certificate and technical documentation review. If the
death/irreversible-deterioration limb applies — plausible for a contraindication
that, if missed, could kill — the class is III and the burden is materially
higher.

Nobody without notified-body experience should fix this class. It is recorded as
`UD-03` in `reports/global-platform/UNRESOLVED_DECISIONS.md`.

---

## 4. GDPR posture

Health data is a special category under Art. 9. Lawful processing requires an
Art. 9(2) condition (explicit consent, or provision of health care by a
professional bound by secrecy, as the deployment context dictates) **plus** an
Art. 6 basis, **plus** the Art. 32 security obligations, **plus** the Art. 35
DPIA where processing is likely to result in high risk — which clinical decision
support plainly is.

| Obligation | Current state | Gap |
|---|---|---|
| Art. 9 condition recorded per processing purpose | Not implemented | No lawful-basis register |
| Art. 30 records of processing | Not written | Organisational |
| Art. 32 security of processing | Partial — auth enforced, tenant isolation, audit log | No encryption at rest, no key management, no pseudonymisation |
| Art. 35 DPIA | Not performed | Required before any EU deployment |
| Art. 28 processor agreements | None | Organisational |
| Art. 15–22 data subject rights | Deletion/export not implemented | Technical gap |
| Art. 33/34 breach notification | No process | Organisational |
| Art. 44+ transfers outside EEA | Not assessed | Blocks non-EU hosting |

**Do not claim GDPR compliance.** The technical and organisational measures are
partial; the accountability obligations (records, DPIA, DPO assessment, contracts)
are absent.

---

## 5. What would have to be true before a lawful EU clinical deployment

1. **Qualification and classification confirmed** under Rule 11 by a
   notified-body-experienced consultant, with the class reasoned explicitly
   against the death/irreversible-deterioration limb.
2. **AI Act classification** determined for the copilot, and the combined
   obligation set mapped.
3. **QMS certified** to ISO 13485 by a notified body, with the MDR annexes.
4. **Technical documentation** compiled per MDR Annex II/III — including the
   data-provenance and controlled-supply evidence that the CC BY-NC-SA corpus
   today prevents.
5. **Clinical evaluation** per MDR Article 61 and Annex XIV, with a clinical
   evaluation plan, a report, and post-market clinical follow-up.
6. **Usability engineering file** per IEC 62366-1, including summative
   evaluation with representative users.
7. **DPIA completed**; lawful-basis register; processor agreements; transfer
   mechanism if data leaves the EEA.
8. **EUDAMED registration** and a authorised representative if the manufacturer
   is outside the EU.

---

## 6. Unresolved questions

| # | Question |
|---|---|
| Q-EU-1 | Does F-04/F-05 fall in Rule 11's death/irreversible-deterioration limb, giving class III rather than IIa? |
| Q-EU-2 | Does the "simple search of a database" carve-out cover F-01 and, if so, on what authority? |
| Q-EU-3 | What is the MDCG-consistent treatment of a citation-only generative explainer (F-12)? |
| Q-EU-4 | Under the AI Act, is F-12 a high-risk AI system, and when do the obligations bite? |
| Q-EU-5 | Can one QMS serve both MDR and the AI Act, or are two management systems required? |
| Q-EU-6 | What is the realistic notified-body timeline and cost at the class determined in Q-EU-1? |
| Q-EU-7 | Does the platform act as processor or controller for each deployment model? |
| Q-EU-8 | Is an EU authorised representative required from first pilot, or only at CE marking? |

---

## 7. Status summary

| Item | State |
|---|---|
| Instrument identified | Yes — MDR, Rule 11 governs |
| Verified against source | **No** |
| Classification | **No** — hypothesis only |
| AI Act position | **Not determined** |
| QMS certified | **No** |
| Clinical evaluation | **No** |
| GDPR accountability | **No** — technical measures partial |
| Lawful to deploy clinically in the EU today | **No** |

`REGULATORY_ASSESSMENT_PENDING`. `HUMAN_APPROVAL_REQUIRED`.
