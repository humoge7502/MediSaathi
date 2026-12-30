# CLINICAL_DATA_PROVENANCE.md — which rules depend on which data, and at what evidence tier

**Document ID:** DATA-005
**Version:** 1.0
**Date:** 2026-12-27
**Companions:** `docs/DATASET_REGISTER.md`, `docs/DATA_LICENSING_MATRIX.md`, `docs/DATA_QUARANTINE_REGISTER.md`

> **The question this document answers.** A clinician reading a MediSaathi verdict
> is entitled to know what the finding rests on. Not "the system says so" — the
> actual chain: which rule fired, which table that rule lives in, which upstream
> source the table row came from, and whether anyone qualified has ever looked at
> it.
>
> **The distinction that matters most.** There are six ways a clinical rule can
> come to exist in this repository, and they are *not* interchangeable. Treating
> a repository-derived inference as though it were an independently sourced
> clinical fact is the failure mode PR #1 named, and it is a fabrication even when
> every individual number is right.

---

## 1. The six evidence tiers

Every rule below carries exactly one tier. A rule may not be promoted between
tiers without the evidence that justifies the promotion.

| Tier | Name | What it means | Who may assert it |
|---|---|---|---|
| **T1** | Independently sourced | A statement traceable to a published source that says it directly — a label section, a peer-reviewed paper, a regulator's list | Engineering, with the citation |
| **T2** | Manufacturer documentation | Summary-of-product-characteristics or label text, paraphrased | Engineering, with the citation |
| **T3** | Repository-derived logic | An inference the repository made — a coverage pattern, an edit-distance expansion, a threshold chosen by the author | Engineering, **must be labelled as such** |
| **T4** | Synthetic test assumption | A value invented to exercise a code path in a fixture | Engineering, fixtures only |
| **T5** | Unverified hypothesis | A belief with no source and no test | Nobody should rely on it |
| **T6** | Clinician-approved | A rule a qualified, named reviewer has signed | **Nobody yet — no clinical lead exists** |

**T3, T4 and T5 are not clinical evidence.** They may drive code, but they may
not be presented to a user, an investor or a regulator as though they were
sourced facts. T6 is empty in this repository and stays empty until HRD-12 is
closed.

---

## 2. Rule families and their measured provenance

Row counts below were measured from the shipped files on 2026-12-27.

Each rule family below now has a stable per-rule identifier and an approval state in
`docs/CLINICAL_RULE_REGISTRY.md` (`data/rule_registry.json`). Every rule is `draft`: **T6 = 0**.

### 2.1 Interaction rules — 9,660 pairs

| Field | Value |
|---|---|
| **Rule family** | Drug–drug interaction findings |
| **Table** | `data/interactions.csv` |
| **Tier** | **T1/T3 mixed, and the mix is not separable** |
| **Measured split** | **9,656 of 9,660 rows are DDInter-derived**; 3 cite BMJ; 1 is label-level pharmacology |
| **Source breakdown** | 4,967 `DDInter 2.0 (level Moderate)` · 3,084 `DDInter 2.0 coverage pattern (CC BY-NC-SA 4.0)` · 1,089 `(level Major)` · 499 `(level Minor)` · 17 bare `DDInter` |
| **Severity mapping** | DDInter Minor→mild, Moderate→moderate, Major→severe (T2 — the mapping is the repository's own reading) |
| **Licence** | CC BY-NC-SA 4.0 — **QUARANTINED**, HRD-02 |
| **Approver** | None |

**The finding.** The 3,084 rows labelled "coverage pattern" are the interesting
ones: DDInter supplied the *pair* and the severity level, but the mechanism and
management text was authored by the repository. That makes those rows **T3 for
the explanation and T1 for the assertion that an interaction exists** — a two-tier
dependence inside a single row, which the table does not record.

**The consequence for licensing.** With 9,656 of 9,660 rows derived from one
NonCommercial source, this table cannot be partially cleared. Any commercial
build either licenses DDInter or ships no interaction screening at all. There is
no 122-row remnant available here, unlike the confusables table.

### 2.2 Contraindication rules — 1,267 rules

| Field | Value |
|---|---|
| **Rule family** | Contraindication findings (hard stops) |
| **Table** | `data/contraindications.csv` |
| **Tier** | **T1/T2 for 696 rows; nothing for 571 rows** |
| **Measured split** | 677 `[FDA SPL]` (T1 — US Government work) · 14 `[EMC]` (T2 — publisher copyright) · 5 `[CLASS]` (T3 — repository class-level inference) · **571 with no citation tag (T5)** |
| **Licence** | Mixed — **PENDING**, HRD-03 |
| **Approver** | None |

**The finding.** 571 rules — **45% of the table** — carry no citation at all.
They are not T1, not T2, not even T3 with a stated basis: they are assertions of
unknown origin. That is simultaneously the largest clinical-provenance gap in the
repository and the largest licensing gap, because an unattributable rule cannot
be shown to fall under any licence.

**Why this is not a documentation problem.** A contraindication rule produces a
hard stop. A wrong hard stop withholds a legitimate medicine; a missing one
permits a dangerous one. Either direction is harm, and neither can be audited
when the rule has no source.

### 2.3 Dose ceilings — 305 molecules

| Field | Value |
|---|---|
| **Rule family** | Aggregate daily-dose ceilings |
| **Table of record** | `data/reference/dose_caps.csv`, generated into `apps/web/src/lib/safety/dose-caps.generated.ts` |
| **Tier** | **T1/T2, with the tier recorded per row** |
| **Review status** | 278 `curated` · 27 `adjudicated` |
| **Basis distribution** | 257 `licensed` · 29 `non-ceiling` · 5 `supervised` · 4 `level-guided` · 2 `weight-based` · 2 `indication-dependent` · 2 `salt-specific` · 1 each `renal-adjusted`, `maintenance`, `otc-vs-prescription`, `qt-risk` |
| **Licence** | Repo-authored compilation — **PENDING**, HRD-04 |
| **Approver** | None — 27 rows are marked `adjudicated` but no adjudicator is named |

**What is genuinely good here.** This is the only clinical table in the
repository that carries its own provenance and review state per row, and the only
one where a reader can see *why* a number is a ceiling (`basis`) rather than only
*that* it is. The `lowered_by` column goes further: it records which declared
patient context lowers the ceiling, which is why RES-17 could make citalopram's
20 mg elderly limit actually operate.

**The gap.** "curated" and "adjudicated" are states, not signatures. No named
person, no qualification, no date. Under a QMS those 27 rows are not adjudicated
in any audit-usable sense (**HRD-12**).

### 2.4 QT-prolongation stack rule — 27 molecules

| Field | Value |
|---|---|
| **Rule family** | ≥3 concurrent QT-prolonging drugs → severe |
| **Tables** | `data/reference/qt_prolonging.csv` (47 rows) + `MOLECULE_GROUPS.qt_prolonging` in `engine.py` (27 in-plane) |
| **Tier** | **T3 — a category-equivalent compilation, not a redistributed list** |
| **Bands present** | 13 Known · 32 Possible · 2 Conditional; only Known fires the rule |
| **Licence** | CredibleMeds production licence required — **QUARANTINED**, HRD-06 |
| **Approver** | None |

**The judgement call embedded here.** `ofloxacin` sits in the Conditional band but
is retained in the in-plane set because the pre-expansion plane already screened
it, and dropping it would have been a silent safety regression. That is a
defensible engineering decision and it is documented — but it is **T3**, and it has
never been reviewed.

### 2.5 Identity resolution — 2,836 brand rows, 583 molecules

| Field | Value |
|---|---|
| **Rule family** | Mapping a prescription line to a molecule |
| **Table** | `data/brands.csv` (+ `data/reference/rxnorm_molecule_map.csv` for cross-checking) |
| **Tier** | **T3 — the catalogue is data; the resolution law is the repository's** |
| **Licence** | PMBJP has no licence — **PENDING**, HRD-01 |
| **Approver** | None |

**Why this is T3 despite being "just a catalogue".** The catalogue supplies rows.
The *law* — longest brand key wins, no fuzzy core scan, whitespace folded — is a
repository invention (RES-19), chosen because with the real catalogue loaded the
fuzzy scan misresolved 575 of 1,909 ambiguous cores. That law is well-tested and
well-argued, and it is still not sourced clinical evidence.

**Measured identity gaps.** TD-19 records 3 molecule cells naming a *form* rather
than an ingredient (`metformin_sr`, `metoprolol_sr`, `paracetamol_syrup`), of
which the syrup rows address **no rule at all** — no interaction, no
contraindication, no ceiling — while syrups are the paediatric weight-based class.
TD-20 records 83 molecules of 583 addressed by no rule, and 171 brand rows
therefore addressing nothing.

### 2.6 Confusable-name pairs — 318

| Field | Value |
|---|---|
| **Rule family** | Identity fragility → confirm queue |
| **Table** | `data/reference/salad_confusables.csv` |
| **Tier** | **T1/T3 mixed, and separable by column** |
| **Measured split** | **196 FDA/ISMP-derived** (`fda_ismp_curated`, `generic_level`) · **122 repo-derived** (`edit_distance`, `in_formulary`) |
| **Licence** | Mixed — **PENDING**, HRD-08 |
| **Approver** | None |

**This is the only blocked table that can be partially cleared today**, because
the provenance is already a column. A commercial build could ship the 122
repo-derived pairs without a licence negotiation. It is not done because the
decision to reduce capability is not an engineering decision.

### 2.7 Antibiotic stewardship — AWaRe column

| Field | Value |
|---|---|
| **Rule family** | Access/Watch/Reserve signal |
| **Location** | `aware_class` column, `data/brands.csv` |
| **Tier** | **T1** — WHO AWaRe book 2023, ISBN 978-92-4-006238-2 |
| **Licence** | CC BY-NC-SA 3.0 IGO — **QUARANTINED**, HRD-05 |
| **Approver** | None |

Well-sourced, correctly cited, and unusable commercially without permission.

### 2.8 Copilot explanations — 2,395 chunks

| Field | Value |
|---|---|
| **Rule family** | Explanatory prose attached to a verdict |
| **Location** | `apps/web/src/lib/ai/knowledge.ts`, `data/kb/knowledge_chunks.jsonl` |
| **Tier** | **T1/T2 — sourced, paraphrased, tagged** |
| **Split** | MedlinePlus 1,160 · NHS 960 · mixed 218 · **other 27** |
| **Licence** | MedlinePlus/NHS — **CLEARED_WITH_CONDITIONS**, HRD-09 |
| **Approver** | None |

**The safety boundary.** The copilot explains a verdict that the deterministic
engine already produced. It does not set one. That separation is the reason this
table being partly unidentified is a moderate risk rather than a critical one —
but the 27 unidentified chunks still have to be cited or removed.

---

## 3. Where the tiers currently stand, counted

| Tier | Rules | Share of clinical rules | May be shown to a user as sourced? |
|---|---|---|---|
| **T1** — independently sourced | 677 contraindications + 2,836 AWaRe rows + ~9,656 interaction assertions | majority | Yes, with citation |
| **T2** — manufacturer documentation | 14 EMC contraindications + label-derived ceilings | small | Yes, with citation |
| **T3** — repository-derived | 5 CLASS rules, 3,084 interaction mechanisms, identity law, QT compilation, 122 confusables | substantial | **Only if labelled** |
| **T4** — synthetic | 111 fixtures, 150 timelines, 250 sentences | n/a (tests) | **Never, outside tests** |
| **T5** — unverified | **571 contraindication rules** | **45% of that table** | **No** |
| **T6** — clinician-approved | **0** | **0%** | **Nothing may claim this** |

**T6 is zero, and that is the single most important number on this page.** No
clinical rule in this repository has been approved by a qualified reviewer,
because no qualified reviewer has been appointed (**HRD-12**). Every document that
describes a rule as "validated" or "approved" is wrong until that changes.

---

## 4. Rules that depend on more than one tier

Three cases where a single artefact straddles tiers, recorded because a naive
"tier per table" reading would misrepresent them.

| Artefact | Dependence |
|---|---|
| 3,084 interaction rows marked "coverage pattern" | DDInter supplied the pair and severity (**T1**); the repository authored the mechanism text (**T3**). A reader is shown both, undifferentiated |
| The dose-cap `note` column | The number is T1/T2; the advisory sentence is T3 prose |
| The verify pipeline's NLG templates | The finding is deterministic; the sentence is a template selected by code (**T3** wording over **T1** content) |

**This is the "templated rules are indistinguishable from sourced ones" finding
in its precise form.** The fix is not to delete the T3 material — much of it is
good, argued and tested — but to *label* it, so a clinician can tell which part of
a sentence came from a label and which part came from a code author's judgement.

---

## 5. What would make this document unnecessary

In order of impact:

1. **Appoint a clinical lead (HRD-12).** Without one, T6 stays empty and no rule
   can ever be described as approved.
2. **Resolve the 571 uncited contraindication rules (HRD-03).** This is the
   largest single provenance gap and the cheapest large improvement: attribute or
   delete.
3. **Label T3 material at the point of display.** A footnote on every verdict
   saying which tier produced it would close the misrepresentation risk without
   any licensing change.
4. **Licence or replace the DDInter corpus (HRD-02).** Until then no interaction
   provenance claim can survive diligence, because 99.96% of it is one source
   used without permission.

---

## Change log

| Date | Change |
|---|---|
| 2026-12-27 | Initial provenance record. Tiers assigned per rule family from measurement of the shipped files. Interaction corpus measured at 9,656/9,660 DDInter-derived — which means it cannot be partially cleared. T6 confirmed empty. |
