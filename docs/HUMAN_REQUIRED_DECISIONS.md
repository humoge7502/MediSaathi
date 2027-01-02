# HUMAN_REQUIRED_DECISIONS.md — decisions engineering may not make

**Document ID:** GOV-HRD-001
**Version:** 1.0
**Date:** 2026-12-27
**Status:** `HUMAN_REVIEW_REQUIRED` for every row below

> **What this register is.** A list of decisions this repository is waiting on,
> written so a qualified person can make each one without first reading the
> codebase. Nothing here is approved. Nothing here may be marked approved by
> anyone other than the named authority.
>
> **What it is not.** It is not a to-do list for engineers, and no engineer may
> close a row by changing code. Where a row says engineering is complete, the
> engineering exists *to make the decision cheap*, not to make it.

Every row has the same shape, so a reader can compare them: **what is blocked**,
**why engineering cannot decide it**, **the evidence already gathered**, **the
options**, **what it costs to leave undone**, and **who holds the authority**.

---

## How to use this register

1. Find the row whose `Blocks` field matches what you are trying to ship.
2. Read `Evidence` — this is what the repository can prove, measured.
3. Choose among `Options`; the register deliberately does not choose for you.
4. Record the decision in the row's `Decision` field, with your name, role,
   qualification and date. Do not delete the row: the record that a decision was
   made is itself evidence.
5. If the decision is "do nothing yet", write that down too. An explicit deferral
   is a decision; silence is not.

Rows are grouped by authority because the same person rarely owns two groups.

---

## Group A — Data licensing (authority: founder + legal counsel)

### HRD-01 — Jan Aushadhi PMBJP catalogue: may it be used commercially?

| Field | Value |
|---|---|
| **Blocks** | Identity resolution — the function that maps a prescription line to a molecule. Without it no rule table can be reached at all. |
| **Dataset** | `data/brands.csv`, 2,836 rows |
| **Licence status** | No explicit open licence is published for the PMBJP catalogue. |
| **Why engineering cannot decide** | Absence of a licence is not permission. Whether Indian government catalogue data may be incorporated into a commercial product, or only redistributed with permission, is a legal question about a specific government programme's terms. |
| **Evidence** | `data/sources.json` records `"redistribution": "unverified"` and the summary "Government of India catalogue data has no explicit open licence". The file now carries a per-row `source` label and `data/strata_register.json` measures it (2026-12-30): **2,218 Jan-Aushadhi-family rows** (54 label values incl. category names), 606 `Indian market brand (MRP approx)`, 12 `MediSaathi curated` — but that 2,218/618 split **does not reconcile** with the recorded 1,498 PMBJP + 1,338 DataPack inputs, so the label cannot yet be trusted as the upstream boundary. |
| **Options** | (a) Obtain written permission from the Jan Aushadhi programme. (b) Treat the catalogue as unusable and rebuild identity resolution from a licensed catalogue. (c) Ship without the PMBJP stratum: the per-row `source` label and `data/strata_register.json` now exist (P1-10, 2026-12-30), but the label's 2,218/618 split does not reconcile with the 1,498 + 1,338 upstream counts — reconciling that is engineering work still owed before (c) can be executed safely. |
| **Cost of deferral** | The product cannot be sold in any market until resolved, because identity resolution is the first step of every clinical function. |
| **Authority** | Founder, with legal counsel. Engineering can complete option (c) if directed. |
| **Decision** | *(not made)* |

### HRD-02 — DDInter interaction corpus: licence, replace, or restrict?

| Field | Value |
|---|---|
| **Blocks** | Interaction screening — 9,660 pairs, the substance of the safety plane. |
| **Dataset** | `data/interactions.csv` |
| **Licence status** | **CC BY-NC-SA 4.0.** NonCommercial forbids revenue-generating use; ShareAlike obliges any derivative corpus to carry the same licence. |
| **Why engineering cannot decide** | This is a conflict between the business model and the data licence. No amount of engineering resolves it; only a licence, a replacement source, or a change of business model does. |
| **Evidence** | `data/sources.json` records the licence with its URL and states: "The NonCommercial term forbids the SaaS business model, and ShareAlike propagates to any derivative corpus built from these rows." `tools/check_dataset_approval.py` fails a commercial build on this source, by design. |
| **Options** | See §4 of `docs/data/DATA_LICENSING_REGISTER.md` for the full five-option analysis (commercial licence / replace / license a commercial DB / author in-house / restrict to non-commercial). That analysis predates this register and remains the better treatment. |
| **Cost of deferral** | The product is unsellable. This is the single largest commercial blocker in the repository. |
| **Authority** | Founder + legal counsel + commercial negotiation. |
| **Decision** | *(not made)* |

### HRD-03 — Contraindication rules: what happens to the 571 uncited rows?

| Field | Value |
|---|---|
| **Blocks** | Contraindication screening — 1,267 rules, of which some can return a hard stop. |
| **Dataset** | `data/contraindications.csv` |
| **Licence status** | Mixed: 677 rows cite `[FDA SPL]`, 14 cite `[EMC]`, 5 cite `[CLASS]`, **571 carry no citation tag at all**. |
| **Why engineering cannot decide** | An uncited rule is simultaneously a licensing problem (unattributable to any source, so no licence can be established) and a clinical-provenance problem (nobody can check whether it is true). Deciding whether to keep, attribute or delete a clinical rule is a clinical decision. |
| **Evidence** | Measured 2026-12-27 over all 1,267 rows by parsing the `note` citation tag. This is the concrete form of PR #1's finding that "templated rules are indistinguishable from sourced ones". |
| **Options** | (a) Attribute each uncited row to a source, which is pharmacist work. (b) Delete the uncited rows and accept reduced contraindication coverage, disclosed. (c) Keep them but mark every verdict that depended on an uncited rule, so the reader knows the provenance tier. |
| **Cost of deferral** | A clinical rule that cannot be attributed is a rule that cannot be defended in a regulatory review, an incident investigation, or a diligence conversation. |
| **Authority** | Clinical lead (attribution/deletion) + legal counsel (licence effect). Engineering can implement (c) mechanically once directed. |
| **Decision** | *(not made)* |

### HRD-04 — Dose-cap table: is a transcribed numeric compilation protectable?

| Field | Value |
|---|---|
| **Blocks** | Daily dose ceilings — 305 molecules. |
| **Dataset** | `data/reference/dose_caps.csv` |
| **Licence status** | Repo-authored compilation over public label text; the file carries its own `source` and `review_status` columns (278 `curated`, 27 `adjudicated`). |
| **Why engineering cannot decide** | A fact is generally not copyrightable, but the selection and arrangement of a table can be. Whether this specific table is protectable in the target jurisdictions is a legal question, and the existing register and this register originally disagreed about the answer. |
| **Evidence** | The disagreement itself is the finding: `docs/data/DATA_LICENSING_REGISTER.md` marks this **CLEAR**; `data/dataset_approval.json` marks it **PENDING_LEGAL_REVIEW**. Two licensing records giving different answers is exactly the failure the approval gate exists to prevent. Reconciled here in favour of "unresolved", because the permissive reading has not been tested. |
| **Options** | (a) Obtain a written opinion. (b) Treat it as repository-authored and clear it on the MIT grant, recording the reasoning. (c) Rebuild the table from openFDA SPL alone. |
| **Cost of deferral** | Low relative to HRD-02, but it keeps a clinical table in an ambiguous state that a diligence reviewer will flag. |
| **Authority** | Legal counsel. |
| **Decision** | *(not made)* |

### HRD-05 — WHO AWaRe column: licence it, or drop the stewardship signal?

| Field | Value |
|---|---|
| **Blocks** | Antibiotic stewardship classification, carried as the `aware_class` column on `data/brands.csv`. |
| **Licence status** | **CC BY-NC-SA 3.0 IGO** — same NonCommercial and ShareAlike terms as HRD-02. |
| **Why engineering cannot decide** | Permission from WHO is a negotiation, not a code change. |
| **Evidence** | The classification is a column inside `brands.csv`, not a separate file, so it cannot be dropped by deleting a file. Distribution measured 2026-12-24: Access 2,602 / Watch 225 / Reserve 9. |
| **Options** | (a) Request commercial permission from WHO. (b) Drop the column for commercial builds (engineering work; reduced capability must then be disclosed, not silently omitted). (c) Substitute a locally derived classification with a documented basis. |
| **Cost of deferral** | Blocks the same commercial path as HRD-02, though it affects a narrower function. |
| **Authority** | Founder + legal counsel. |
| **Decision** | *(not made)* |

### HRD-06 — CredibleMeds QT categories: buy the production licence?

| Field | Value |
|---|---|
| **Blocks** | The ≥3 QT-prolonging stack rule; feeds severe-interaction verdicts. |
| **Dataset** | `data/reference/qt_prolonging.csv` (47 rows: 13 Known, 32 Possible, 2 Conditional) and `MOLECULE_GROUPS.qt_prolonging` (27 in-plane molecules). |
| **Licence status** | CredibleMeds states that commercial use requires an agreement. No production licence is held. |
| **Why engineering cannot decide** | Purchasing a licence is a commercial act. |
| **Evidence** | `NOTICE` already discloses this accurately. The in-plane set is described as a "category-equivalent compilation, not a redistributed CredibleMeds table" — a distinction that matters legally and that only counsel can confirm is sufficient. |
| **Options** | (a) Purchase the licence. (b) Remove the QT stack rule from commercial builds, and disclose the reduced capability. |
| **Cost of deferral** | Option (b) is a genuine safety regression, so this decision has a clinical cost, not only a commercial one. |
| **Authority** | Founder. |
| **Decision** | *(not made)* |

### HRD-07 — RxNorm / UMLS: is the licence held by the operating entity?

| Field | Value |
|---|---|
| **Blocks** | Nothing directly — RxNorm supports identity resolution rather than a verdict rule. But redistribution of RxNorm content is restricted. |
| **Dataset** | `data/reference/rxnorm_molecule_map.csv`, 386 molecules. |
| **Licence status** | UMLS licence; free to use with registration. |
| **Why engineering cannot decide** | Whether a licence is *held* is an organisational fact, not a code fact. The repository records that one is required; it cannot record that one exists. |
| **Evidence** | 113 of 386 identities are marked `needs_rxnav_lookup` against 273 `verified_knowledge` (see TD-20 in `docs/TECH_DEBT.md`), so a substantial part of the map is known-incomplete independent of the licence question. |
| **Options** | (a) Confirm the UMLS licence is held and register users. (b) Remove RxNorm-derived content. |
| **Cost of deferral** | Low clinically; moderate in diligence, because it is a question an acquirer will ask and a "we will check" answer is a red flag. |
| **Authority** | Founder / operations. |
| **Decision** | *(not made)* |

### HRD-08 — Confusable-pair table: which stratum ships?

| Field | Value |
|---|---|
| **Blocks** | Look-alike/sound-alike fragility, which feeds the confirm queue. |
| **Dataset** | `data/reference/salad_confusables.csv`, 318 pairs. |
| **Licence status** | Mixed, and the split is now measured: **196 FDA/ISMP-derived** rows (types `fda_ismp_curated`, `generic_level`) and **122 repo-derived** rows (types `edit_distance`, `in_formulary`). |
| **Why engineering cannot decide** | ISMP lists are publisher copyright. Whether the derived stratum is a protectable derivative of them, or an independent computation, is a legal question. |
| **Evidence** | Measured 2026-12-27 from the `source` and `type` columns. The existing register marked this table **CLEAR**; that was wrong, and this measurement is why. |
| **Options** | (a) Keep the repo-derived 122 and drop the ISMP stratum for commercial builds. (b) License ISMP content. |
| **Cost of deferral** | The fragile stratum is already documented as too small to support a strong claim (TD-13), so the clinical cost of option (a) is bounded and measurable. |
| **Authority** | Legal counsel. Engineering can implement (a) from the existing columns. |
| **Decision** | *(not made)* |

### HRD-09 — Copilot knowledge base: clear the 27 "other" chunks

| Field | Value |
|---|---|
| **Blocks** | Explanatory answers only. The copilot explains a verdict; it does not set one. |
| **Dataset** | `apps/web/src/lib/ai/knowledge.ts`, `data/kb/knowledge_chunks.jsonl` — 2,395 chunks. |
| **Licence status** | MedlinePlus (NIH) 1,160; NHS 960 under the Open Government Licence; mixed 218; **other 27**. |
| **Why engineering cannot decide** | The 27 "other" chunks have no identified provenance, so no attribution statement can be written for them. |
| **Evidence** | The provenance split is recorded in `data/sources.json`. The chunks are described as original paraphrases with source tags, not verbatim extracts, which materially reduces the risk for the 2,368 identified ones. |
| **Options** | (a) Identify and cite the 27. (b) Delete them. Option (b) is trivial engineering and does not need permission — it is listed here because deleting content is a product decision, not a licence one. |
| **Cost of deferral** | Small. This row is the cheapest on the register. |
| **Authority** | Founder (product), legal counsel (residual risk). |
| **Decision** | *(not made)* |

---

## Group B — Clinical (authority: a qualified clinical lead, who does not yet exist)

### HRD-10 — The population gate boundary and wording (hazard H-09)

| Field | Value |
|---|---|
| **Blocks** | Closing hazard H-09, described in `docs/clinical/CLINICAL_RISK_MANAGEMENT.md` as "the weakest control in the risk file". |
| **The gap** | Intended use excludes paediatric, pregnancy, renal and hepatic patients. **On 2026-12-27 the software now enforces a default exclusion** — see "What engineering has done" — but the boundary and the wording have not been clinically approved. |
| **Why engineering cannot decide** | Which patient characteristics trigger a refusal, at what thresholds, and what the refusal says are clinical decisions. |
| **Evidence** | **Before the gate** (verified): `apps/api/app/verdict.py` and `apps/web/src/lib/safety/engine.ts` consumed age and renal context codes only to lower a ceiling or fire a contraindication; no path refused an out-of-population verdict. **After the gate** (`6acaed9` API, `b105d74` web): both planes refuse before any finding. `apps/api/tests/test_population_gate.py` (34 tests) and `apps/web/tests/population-gate.test.ts` (23 tests) assert it, and a cross-tier test asserts the two boundary sets are equal. Waiting on this decision: whether the over-inclusive default is the right boundary. |
| **What engineering has done** | Built the mechanism, not the boundary: a fail-closed refusal routed to human review, with the exclusion set as a named constant (`POPULATION_GATE_CODES`) and the wording separate, so a clinician can confirm or narrow either without touching verdict logic. Default is deliberately over-inclusive (every age<18 band, pregnancy, lactation, renal/hepatic). Undeclared patients are not gated — absence of a context is not evidence of an adult, a separate hazard. |
| **Options** | (a) Confirm a conservative boundary (e.g. any age <18, any renal/hepatic code) and approve the refusal wording. (b) Narrow it per drug class. (c) Declare the product adult-only and remove the context inputs. |
| **Cost of deferral** | **Direct patient harm is plausible.** This is the highest-severity open item in the repository and the only one where the cost of deferral is measured in harm rather than money. |
| **Authority** | Clinical lead (qualified, named, ideally a physician or pharmacist with paediatric experience). |
| **Decision** | *(not made)* |

**Engineering update (2026-12-30):** the web verify route now merges the selected patient's stored `ageYears`/`contexts` with visit declarations, and plan start re-screens legacy pass records against the current profile; a refused base verdict suppresses the regimen sub-verdict. This closes the stored-profile bypass but does not approve the boundary, the wording, or the missing-information policy. See `docs/CLINICAL_SAFETY_DECISION_BRIEF.md`.

### HRD-11 — Corpus-coverage disclosure wording (hazard H-02)

| Field | Value |
|---|---|
| **Blocks** | Telling a user that the corpus covers a finite set of molecules and that an out-of-corpus pair was not examined. |
| **The gap** | A pair that is not in the corpus returns "no documented interaction", which reads as clean. Silence is currently indistinguishable from safety. |
| **Why engineering cannot decide** | The wording is a clinical communication decision. |
| **Evidence** | TD-20 in `docs/TECH_DEBT.md`, measured: of 583 distinct molecules in the catalogue, **83 appear in no interaction, contraindication or dose-cap row at all**, and 171 brand rows therefore address nothing. |
| **Options** | (a) Approve wording that discloses coverage on every verdict. (b) Disclose only when a molecule is uncovered. |
| **Cost of deferral** | Moderate, and it compounds HRD-03: an uncited rule and an unexamined pair look identical to a user. |
| **Authority** | Clinical lead. |
| **Decision** | *(not made)* |

### HRD-12 — Rule approval: who may sign a clinical rule, and how?

| Field | Value |
|---|---|
| **Blocks** | Any clinical rule being described as approved. There is no rule registry and no approval workflow in the repository. |
| **Why engineering cannot decide** | The register of who is qualified to approve, and the signature that constitutes approval, is a professional-governance question. |
| **Evidence** | `reports/global-platform/IMPLEMENTATION_STATUS.md` records "Rule registry — **Absent**". This register deliberately invents no reviewer names, qualifications or signatures. |
| **Options** | (a) A named, qualified reviewer with a documented process and per-rule sign-off. (b) A clinical advisory arrangement. |
| **Cost of deferral** | Every clinical rule remains `UNAPPROVED`, which is the honest status and must stay visible until this row is closed. |
| **Authority** | Founder + clinical lead. |
| **Decision** | *(not made)* |

### HRD-18 — Which role may perform which clinical or care action?

| Field | Value |
|---|---|
| **Blocks** | Confirming the least-privilege capability table as approved. Enforcement itself is implemented and tested; it is the *policy* that needs sign-off. |
| **Why engineering cannot decide** | Which professional may verify a prescription, resolve a pharmacist queue item, add a caregiver, or accept a dose on a patient's behalf is a **professional-responsibility** question, not a technical one. Getting it wrong in either direction causes harm: too permissive and an unauthorised person acts clinically; too restrictive and a pharmacist cannot do their job. |
| **Evidence** | `src/lib/auth-gate.ts` defines `CAPABILITY_ROLES` (`read`, `care_write`, `clinical_write`, `admin`) and every guarded route calls `guardWith(capability)`; `apps/web/tests/auth-gate.test.ts` asserts the table and fails if a route reverts to bare `guard()`. The table is documented in `docs/ACCESS_CONTROL_MATRIX.md` §3 as a **provisional engineering default**. |
| **What engineering has done** | Built the mechanism and a conservative starting policy: `viewer` reads only; `caregiver` adds care writes (doses, reminders, family coordination); `clinician`/`reviewer` add clinical writes (verify, plans, queue resolution); `owner`/`admin` also get demo reset. Changing a role's powers is a one-line, reviewable diff. |
| **Options** | (a) Approve as-is. (b) Adjust per professional scope (e.g. only a pharmacist may resolve a queue item; only a prescriber may verify). (c) Introduce segregation of duties (a verifier may not also resolve their own queue item). |
| **Cost of deferral** | The product enforces a role model nobody qualified has reviewed, so a pilot may either over- or under-permit. It is enforced, not absent, so the risk is a wrong policy rather than no policy. |
| **Authority** | Clinical lead + counsel (professional scope), product owner for non-clinical roles. |
| **Decision** | *(not made)* |

---

## Group C — Regulatory (authority: a qualified regulatory professional)

### HRD-13 — India: CDSCO classification under MDR-2017

| Field | Value |
|---|---|
| **Blocks** | Any statement about whether MediSaathi is a medical device in India, and therefore whether it may be marketed there. |
| **Why engineering cannot decide** | Classification is a regulatory determination. |
| **Evidence** | `docs/regulatory/INDIA_REGULATORY_ASSESSMENT.md` and `docs/clinical/INTENDED_USE.md` already enumerate every function and deliberately leave every classification column `REGULATORY_ASSESSMENT_PENDING`. |
| **Options** | Engage a regulatory consultant; obtain a written classification opinion. |
| **Cost of deferral** | Blocks India launch. India is the intended first market, so this sits on the critical path. |
| **Authority** | Regulatory professional + founder. |
| **Decision** | *(not made)* |

### HRD-14 — International classification (US / EU / UK / Singapore)

| Field | Value |
|---|---|
| **Blocks** | Every market outside India. |
| **Why engineering cannot decide** | Four separate jurisdictions, four separate determinations. |
| **Evidence** | Four assessment documents exist in `docs/regulatory/`, all preparation artefacts. |
| **Cost of deferral** | Blocks expansion, which is a later phase, so this is correctly sequenced after HRD-13. |
| **Authority** | Regulatory professional per jurisdiction. |
| **Decision** | *(not made)* |

---

## Group D — Company, commercial and finance (authority: founder)

### HRD-15 — Incorporate, and who owns the IP?

| Field | Value |
|---|---|
| **Blocks** | Every contract, every hire, every investment. A company cannot license data or sell software before it exists. |
| **Why engineering cannot decide** | Legal formation and asset assignment. |
| **Evidence** | `docs/company/INCORPORATION_CHECKLIST.md` and `docs/company/IP_OWNERSHIP_PLAN.md` exist as checklists. No entity is recorded anywhere in the repository. |
| **Cost of deferral** | Blocks HRD-01..09 in practice: a licence is granted to a legal person. |
| **Authority** | Founder + counsel. |
| **Decision** | *(not made)* |

### HRD-16 — Pricing, and when may payment collection be switched on?

| Field | Value |
|---|---|
| **Blocks** | Revenue. Also blocks any statement that the product has a business model rather than a hypothesis. |
| **Why engineering cannot decide** | Pricing is commercial judgement; enabling payment collection additionally requires an entity, tax registration and approved commercial terms. |
| **Evidence** | `docs/business/PRICING_HYPOTHESES.md` and `business/` documents exist. **No customer, no interview, no revenue is recorded anywhere**, and none may be invented. |
| **Options** | Run discovery first; price after evidence. |
| **Cost of deferral** | The product cannot demonstrate willingness to pay, which is what a fundraise requires. |
| **Authority** | Founder. |
| **Decision** | *(not made)* |

### HRD-17 — Equity, financing and dilution

| Field | Value |
|---|---|
| **Blocks** | Any fundraising, and any cap-table statement. |
| **Why engineering cannot decide** | This is the founder's own decision, and it is explicitly reserved: growth, venture capital when justified, retain meaningful minority ownership, preserve partial-secondary and acquisition optionality, avoid unnecessary dilution. |
| **Evidence** | `docs/fundraising/CAP_TABLE_SCENARIOS.md` contains **illustrative** scenarios. They are scenarios, not a cap table, and must never be presented as an established valuation. |
| **Authority** | Founder. |
| **Decision** | *(not made)* |

---

## Summary

| Group | Rows | Closed | The one that matters most |
|---|---|---|---|
| A — Data licensing | 9 | 0 | **HRD-02** (DDInter NonCommercial) — makes the product unsellable |
| B — Clinical | 4 | 0 | **HRD-10** (population gate) — the only one measured in patient harm |
| C — Regulatory | 2 | 0 | HRD-13 — India classification |
| D — Company | 3 | 0 | HRD-15 — incorporation gates the rest |

**The critical path is HRD-15 → HRD-01/02 → HRD-13 → HRD-10 → HRD-12.**

Each step depends on the one before it: a licence is granted to an entity, a
classification depends on what the licensed product does, the population gate is
a clinical decision made by the clinical lead that HRD-12 establishes, and no
investor conversation is credible before HRD-02 is resolved.

**Nothing on this page has been approved.** The register exists so that when a
qualified person does decide, there is somewhere to record it that the whole
team — and a diligence reviewer — can read.

---

## Change log

| Date | Change |
|---|---|
| 2026-12-27 | Initial register. Created because `data/dataset_approval.json` referenced HRD-01..09 and no such register existed. Rows HRD-03, HRD-04 and HRD-08 written from measurements taken the same day, which corrected two claims in `docs/data/DATA_LICENSING_REGISTER.md`. |
