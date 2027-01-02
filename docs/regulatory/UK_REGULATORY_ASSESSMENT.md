# United Kingdom — Regulatory Assessment (Provisional)

**Document ID:** REG-UK-001
**Version:** 0.1 — **PROVISIONAL, SOURCES UNVERIFIED AT DATE OF WRITING**
**Status:** `DOCUMENTED_ONLY` · `REGULATORY_ASSESSMENT_PENDING` · `HUMAN_APPROVAL_REQUIRED`
**Date:** 2026-12-26
**Author:** founding engineering function (not a qualified regulatory professional)

> **Verification warning.** Live retrieval failed during this session
> (`HTTP 402`; see `reports/global-platform/REGULATORY_RESEARCH_LOG.md` §1). No
> URL was opened and confirmed; no document version or section number was
> invented. Briefing for a UK regulatory consultant, not legal advice.

---

## 1. Why the UK is second in the sequence

The UK is second after India for three reasons that are commercial rather than
regulatory: English-language clinical workflow is directly reusable, the NHS
procurement route is well documented and reachable through a small number of
buyer types, and the regulatory regime has, since exit from the EU, been
**diverging** from MDR — which means a UK strategy cannot simply reuse the EU
technical file.

That divergence is also the risk. The UK's position on software as a medical
device has been under active reform, and any assessment written today must be
re-verified at the point of filing rather than trusted for the life of the
project.

---

## 2. The instruments that plausibly apply

| Instrument | Why it may apply | Status |
|---|---|---|
| **UK MDR 2002** (as amended), including the Medical Devices Regulations 2002 | The core device regime for Great Britain | To verify |
| **MHRA guidance on software and AI as a medical device** | Interpretive guidance; MHRA has published a substantial body of software-specific guidance and a planned/prepared regulatory pathway for AI as a medical device | To verify current version |
| **UKCA marking** | The GB conformity mark; CE marking continues to be recognised in GB under published extension arrangements whose end date must be confirmed, not assumed | To verify — **this is time-sensitive** |
| **Northern Ireland** | Follows EU MDR under the Windsor Framework; a separate assessment to GB | To verify |
| **UK GDPR and Data Protection Act 2018** | Health data is special category; Art. 9-equivalent conditions and security obligations apply | To verify |
| **DUAA 2025** (Data (Use and Access) Act) | Recent reform of UK data protection; may change research and health-data provisions | To verify commencement |
| **ISO 13485 / ISO 14971 / IEC 62304** | Standards expected in a UK technical file, as in the EU | To verify |

**Time-sensitive item.** The recognition of CE marking in Great Britain has been
extended more than once by legislation. Whether a CE-marked device could be sold
in GB at a given future date is not a fact this document can state. Any plan that
depends on "CE marking is enough for the UK" must confirm the position at the
date of launch.

---

## 3. Function-level provisional view

The UK analytical frame is close to the EU's, with the same central question:
does software that informs a therapeutic decision fall inside the device
definition, and if so at what class.

| Function | Provisional hypothesis | Confidence |
|---|---|---|
| F-01 Formulary lookup | Likely outside — reference information | Low–moderate |
| F-02 Extraction | Ancillary | Low |
| F-03 Identity resolution | Ancillary but safety-bearing | Low |
| F-04 Interaction screening | **Likely in scope** | Moderate |
| F-05 Contraindication screening | **Likely in scope** | Moderate |
| F-06 Duplicate detection | Likely in scope | Low–moderate |
| F-07 Dose-limit check | Likely in scope where decision-bearing | Low–moderate |
| F-08 Reconciliation | Likely in scope | Low |
| F-09 Review queue | Part of the device's human-factors design | Low |
| F-10 Adherence | Possibly outside | Low |
| F-11 Escalation | Possibly outside | Low |
| F-12 Copilot | **In scope and subject to the AI-as-a-medical-device pathway** | Very low |
| F-13/F-14 | Likely outside | Low–moderate |

### 3.1 The UK-specific complication

MHRA has been explicit that it intends a distinct pathway for AI as a medical
device, with emphasis on lifecycle monitoring rather than one-off approval. A
copilot that explains clinical findings, and any future model that learns from
deployed data, sits squarely in that policy direction. This means the UK
assessment cannot be completed by transposing the EU answer: the UK may impose
**post-market performance monitoring** obligations that the EU regime does not
state in the same form.

---

## 4. UK GDPR posture

| Obligation | Current state | Gap |
|---|---|---|
| Special category condition (Art. 9 UK GDPR) | Not recorded | No lawful-basis register |
| Data protection by design (Art. 25) | Partially evidenced — tenant isolation, auth, fail-closed scoping | No formal record |
| DPIA (Art. 35) | Not performed | Required |
| Records of processing (Art. 30) | Not written | Organisational |
| Processor contracts (Art. 28) | None | Organisational |
| Data subject rights | Deletion/export not implemented | Technical gap |
| Breach notification (72 hours) | No process | Organisational |
| International transfers | Not assessed | Blocks non-UK hosting |

**Do not claim UK GDPR compliance.**

---

## 5. What would have to be true before a lawful UK clinical deployment

1. **Qualification and classification confirmed** against UK MDR 2002 as amended,
   by a UK regulatory professional, with the current MHRA software guidance at the
   date of assessment.
2. **UKCA/CE position confirmed** at the intended launch date, including the
   Northern Ireland dimension if selling there.
3. **QMS certified** to ISO 13485 by a UK-recognised body.
4. **Technical documentation** per the applicable UK requirements, including the
   controlled data supply that the current corpus licence prevents.
5. **Clinical evaluation** sized to the class.
6. **Usability engineering file** per IEC 62366-1.
7. **DPIA completed**; lawful-basis register; processor agreements; transfer
   mechanism.
8. **MHRA registration** of the manufacturer and the device.
9. **Post-market surveillance** commensurate with the AI-as-a-medical-device
   expectations if F-12 is in scope.

---

## 6. Unresolved questions

| # | Question |
|---|---|
| Q-UK-1 | Does F-04/F-05 fall inside the UK device definition, and at what class? |
| Q-UK-2 | What is the CE-marking recognition position in GB at the intended launch date? |
| Q-UK-3 | Does Northern Ireland require a separate EU-conformity route in parallel? |
| Q-UK-4 | What does the current MHRA AI-as-a-medical-device pathway require of F-12 specifically, including post-market monitoring? |
| Q-UK-5 | Has the DUAA 2025 commenced in the provisions affecting health data, and does it change the lawful-basis analysis? |
| Q-UK-6 | What are the MHRA registration fees and timelines at the class determined in Q-UK-1? |
| Q-UK-7 | Does NHS procurement impose additional assurance (e.g. DTAC) beyond regulatory registration? |
| Q-UK-8 | Are there restrictions on publishing performance claims for a device under UK advertising rules? |

---

## 7. Status summary

| Item | State |
|---|---|
| Instruments identified | Yes — 7, §2 |
| Verified against source | **No** |
| Classification | **No** |
| UKCA/CE position | **Not confirmed** |
| QMS certified | **No** |
| Clinical evaluation | **No** |
| UK GDPR accountability | **No** |
| Lawful to deploy clinically in the UK today | **No** |

`REGULATORY_ASSESSMENT_PENDING`. `HUMAN_APPROVAL_REQUIRED`.
