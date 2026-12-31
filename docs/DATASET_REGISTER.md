# DATASET_REGISTER.md — every dataset, its provenance and its rights

**Document ID:** DATA-002
**Version:** 1.0
**Date:** 2026-12-27
**Machine-readable counterpart:** `data/dataset_approval.json`
**Enforced by:** `tools/check_dataset_approval.py` (wired into `make data-check`)

> **How to read this.** `data/sources.json` records what each dataset *is*.
> `data/dataset_approval.json` records what each is *approved for*. This
> register is the human-readable join of the two, plus the row-level provenance
> that neither file carries.
>
> **Every row count below was measured from the shipped file on 2026-12-27**,
> not quoted from metadata. Where a previously published figure disagreed, the
> measurement wins and the disagreement is recorded in §5.

---

## 1. Register

### DS-01 — Brand catalogue

| Field | Value |
|---|---|
| **File** | `data/brands.csv` |
| **Rows** | 2,836 brand rows · 583 distinct molecules (625 as written, before splitting combination rows) |
| **Version** | Snapshot 2026-09-20 (manifest version 2) |
| **Upstream** | Jan Aushadhi PMBJP official catalogue (1,498 rows) UNION MediSaathi DataPack 2026-09-20 (1,338 rows) |
| **Source URL** | `janaushadhi.gov.in` (API); DataPack is repo-authored |
| **Retrieved** | 2026-09-18 (PMBJP), 2026-09-20 (DataPack) |
| **Licence** | Mixed: PMBJP publishes **no explicit open licence**; DataPack rows are repo-authored |
| **Commercial use** | **Undetermined** — absence of a licence grant is not permission |
| **Attribution** | None stated by upstream |
| **Share-alike** | None stated |
| **Derivative restrictions** | Unknown |
| **Redistribution** | `sources.json` records `"unverified"` |
| **Influences clinical output** | **Yes** — identity resolution, the first step of every clinical function |
| **Row-level provenance** | **Present (2026-12-30), but the label does not reconcile.** Every row carries `source`; `data/strata_register.json` measures 2,218 Jan-Aushadhi-family rows (54 label values), 606 `Indian market brand (MRP approx)` and 12 `MediSaathi curated`, 0 unclassified. **Caveat:** that 2,218/618 split does not reconcile with `sources.json`'s "1,498 PMBJP UNION +1,338 DataPack" summary, so the label is a discriminator, not proof of upstream origin (HRD-01) |
| **Approval status** | `PENDING_LEGAL_REVIEW` |
| **Human decision** | HRD-01 |
| **Remediation** | Obtain written PMBJP terms; or reconcile the `source` label with the upstream counts (why 2,218 rows carry a Jan-Aushadhi-family label against a recorded 1,498-row PMBJP input) so the catalogue stratum can be removed by filtering and identity resolution rebuilt |

### DS-02 — Interaction corpus

| Field | Value |
|---|---|
| **File** | `data/interactions.csv` |
| **Rows** | **9,660** interaction pairs |
| **Version** | Snapshot 2026-09-20 |
| **Upstream** | DDInter 2.0 (220,607 raw rows reduced to in-formulary pairs) UNION DataPack pharmacology-templated pairs |
| **Source URL** | `https://ddinter2.scbdd.com/` |
| **Retrieved** | 2026-09-18 (DDInter), 2026-09-20 (DataPack) |
| **Licence** | **CC BY-NC-SA 4.0** — <https://creativecommons.org/licenses/by-nc-sa/4.0/> |
| **Commercial use** | **PROHIBITED** — NonCommercial forbids a revenue-generating deployment |
| **Attribution** | Required (CC BY), with an indication of changes |
| **Share-alike** | **Yes** — any derivative corpus must carry the same licence |
| **Derivative restrictions** | A derivative corpus cannot be proprietary. Subsetting, renaming or reformatting does not remove the obligation |
| **Redistribution** | NonCommercial only |
| **Influences clinical output** | **Yes** — the substance of the safety plane |
| **Severity mapping** | DDInter `Minor`→`mild`, `Moderate`→`moderate`, `Major`→`severe` |
| **Approval status** | `QUARANTINED` |
| **Human decision** | HRD-02 |
| **Remediation** | Commercial licence from SCBDD, a commercially licensed replacement source, or a business-model change. See §4 of `docs/data/DATA_LICENSING_REGISTER.md` for the five-option analysis |

### DS-03 — Contraindication rules

| Field | Value |
|---|---|
| **File** | `data/contraindications.csv` |
| **Rows** | **1,267** rules across 43 condition codes |
| **Version** | Snapshot 2026-09-20 |
| **Upstream** | FDA SPL (DailyMed/openFDA) UNION EMC SPC UNION DataPack label-guidance rules |
| **Source URL** | `https://open.fda.gov/`, `https://www.medicines.org.uk/emc` |
| **Retrieved** | 2026-09-18, 2026-09-20 |
| **Licence** | Mixed: openFDA is a US Government work; EMC SPC is publisher copyright |
| **Commercial use** | **Undetermined** |
| **Attribution** | FDA SPL rows: none required. EMC rows: required |
| **Share-alike** | None |
| **Derivative restrictions** | Unclear for the EMC stratum |
| **Redistribution** | Mixed |
| **Influences clinical output** | **Yes** — can return a hard stop |
| **Row-level provenance** | **Partial, measured 2026-12-27 by parsing the `note` citation tag:** 677 `[FDA SPL]`, 14 `[EMC]`, 5 `[CLASS]`, **571 with no citation tag at all** |
| **Approval status** | `PENDING_LEGAL_REVIEW` |
| **Human decision** | HRD-03 |
| **Remediation** | Attribute or delete the 571 uncited rows; strip the 14 EMC rows from a commercial build or license EMC reuse |

### DS-04 — Daily dose ceilings

| Field | Value |
|---|---|
| **File** | `data/reference/dose_caps.csv` (table of record) |
| **Generated into** | `apps/web/src/lib/safety/dose-caps.generated.ts` via `tools/build_dose_caps.py` |
| **Rows** | **305** molecules |
| **Version** | Snapshot 2026-09-20 |
| **Upstream** | FDA labels and EMC SPCs, compiled by the repository |
| **Retrieved** | 2026-09-20 |
| **Licence** | Repo-authored compilation over public label text |
| **Commercial use** | **Undetermined** — a compilation may be protectable even where the facts are not |
| **Attribution** | Not required for facts; per-row `source` column records the label basis |
| **Share-alike** | None |
| **Derivative restrictions** | Unknown |
| **Redistribution** | Permitted per `sources.json`; contested here (see §5) |
| **Influences clinical output** | **Yes** — every aggregate-dose verdict |
| **Row-level provenance** | **Present.** Columns `basis`, `source`, `review_status`. Measured split: 278 `curated`, 27 `adjudicated`; bases include 257 `licensed`, 29 `non-ceiling`, 5 `supervised`, 4 `level-guided` |
| **Approval status** | `PENDING_LEGAL_REVIEW` |
| **Human decision** | HRD-04 |
| **Remediation** | Obtain an opinion on compilation protectability, or rebuild from openFDA SPL alone |

### DS-05 — WHO AWaRe classification

| Field | Value |
|---|---|
| **File** | Column `aware_class` inside `data/brands.csv` — **not a standalone file** |
| **Rows** | 2,836 brand rows classified, 583 molecules |
| **Distribution** | Access 2,602 · Watch 225 · Reserve 9 |
| **Version** | AWaRe antibiotic book 2023, ISBN 978-92-4-006238-2 |
| **Upstream** | WHO |
| **Licence** | **CC BY-NC-SA 3.0 IGO** — <https://creativecommons.org/licenses/by-nc-sa/3.0/igo/> |
| **Commercial use** | **PROHIBITED** |
| **Attribution** | Required |
| **Share-alike** | **Yes** |
| **Derivative restrictions** | Propagates to any derivative |
| **Redistribution** | NonCommercial only |
| **Influences clinical output** | **Yes** — stewardship signalling |
| **Approval status** | `QUARANTINED` |
| **Human decision** | HRD-05 |
| **Remediation** | WHO commercial permission, or drop the column (engineering work; reduced capability must be disclosed, not silently omitted) |

### DS-06 — QT-prolongation reference

| Field | Value |
|---|---|
| **Files** | `data/reference/qt_prolonging.csv` (47 reference rows), `apps/api/app/safety/engine.py` `MOLECULE_GROUPS.qt_prolonging` (27 in-plane molecules) |
| **Bands** | 13 Known · 32 Possible · 2 Conditional — only Known-risk molecules fire the stack rule |
| **Upstream** | CredibleMeds category-equivalent lists |
| **Source URL** | `https://crediblemeds.org/` |
| **Retrieved** | 2026-09-18 |
| **Licence** | CredibleMeds requires a production licence for commercial use |
| **Commercial use** | **Requires a licence — none held** |
| **Attribution** | Per CredibleMeds terms |
| **Share-alike** | Not applicable |
| **Derivative restrictions** | A "category-equivalent compilation" is not a redistribution, but only counsel can confirm that is sufficient |
| **Redistribution** | Unresolved |
| **Influences clinical output** | **Yes** — contributes to severe-interaction verdicts |
| **Approval status** | `QUARANTINED` |
| **Human decision** | HRD-06 |
| **Remediation** | Purchase the licence; or remove the rule from commercial builds and disclose the reduced capability |

### DS-07 — RxNorm molecule map

| Field | Value |
|---|---|
| **File** | `data/reference/rxnorm_molecule_map.csv` |
| **Rows** | **386** molecules |
| **Upstream** | RxNorm via RxNav REST (NLM) |
| **Source URL** | `https://www.nlm.nih.gov/research/umls/` |
| **Retrieved** | 2026-09-20 |
| **Licence** | UMLS licence; free to use with registration |
| **Commercial use** | **Permitted with conditions** |
| **Attribution** | RxNorm attribution and UMLS notice required |
| **Share-alike** | None |
| **Derivative restrictions** | Must not be redistributed as a standalone dataset |
| **Redistribution** | Permitted with registration |
| **Influences clinical output** | Yes, indirectly — supports identity, not a verdict rule |
| **Completeness note** | **113 of 386** identities are marked `needs_rxnav_lookup` against 273 `verified_knowledge` (TD-20) |
| **Approval status** | `CLEARED_WITH_CONDITIONS` |
| **Human decision** | HRD-07 (confirm the licence is held, not merely required) |

### DS-08 — Confusable pairs (SALAD)

| Field | Value |
|---|---|
| **File** | `data/reference/salad_confusables.csv` |
| **Rows** | **318** pairs |
| **Upstream** | FDA Name Differentiation / ISMP confused-drug-names lists, plus an edit-distance expansion over the shipped formulary |
| **Licence** | ISMP lists are publisher copyright; the edit-distance stratum is repo-authored |
| **Commercial use** | **Undetermined** |
| **Attribution** | Required for the ISMP stratum |
| **Share-alike** | None stated |
| **Derivative restrictions** | Whether the computed stratum is a protectable derivative is unresolved |
| **Redistribution** | Mixed |
| **Influences clinical output** | **Yes** — identity fragility, which feeds the confirm queue |
| **Row-level provenance** | **Present.** `source` and `type` columns. Measured 2026-12-27: **196 FDA/ISMP-derived** (`fda_ismp_curated`, `generic_level`) vs **122 repo-derived** (`edit_distance`, `in_formulary`) |
| **Approval status** | `PENDING_LEGAL_REVIEW` |
| **Human decision** | HRD-08 |
| **Remediation** | Keep the repo-derived stratum for commercial builds and drop the ISMP stratum, or license ISMP |

### DS-09 — FAERS / PvPI signals

| Field | Value |
|---|---|
| **File** | `data/reference/faers_pvpi_signals.csv` |
| **Rows** | 148 signal pointers |
| **Upstream** | openFDA FAERS; Indian PvPI |
| **Licence** | US Government work (openFDA) |
| **Commercial use** | **Permitted** |
| **Influences clinical output** | **No** — pointer rows for review; no verdict depends on them |
| **Note** | Contains no FAERS case narratives |
| **Approval status** | `CLEARED` |

### DS-10 — Copilot knowledge base

| Field | Value |
|---|---|
| **Files** | `apps/web/src/lib/ai/knowledge.ts`, `data/kb/knowledge_chunks.jsonl` |
| **Rows** | **2,395** chunks — 30 curated verbatim, 2,365 source-tagged paraphrases |
| **Upstream split** | MedlinePlus (NIH) 1,160 · NHS 960 · mixed 218 · **other 27** |
| **Licence** | MedlinePlus is NIH content; NHS is Crown copyright under the Open Government Licence where stated |
| **Commercial use** | **Permitted with conditions** |
| **Attribution** | Required per source, wherever content surfaces |
| **Share-alike** | None |
| **Redistribution** | Permitted with attribution |
| **Influences clinical output** | Yes — explains a verdict; does not set one |
| **Approval status** | `CLEARED_WITH_CONDITIONS` |
| **Human decision** | HRD-09 (the 27 unidentified "other" chunks) |

### DS-11 to DS-16 — Non-clinical datasets

| ID | Dataset | Rows | Licence | Commercial | Clinical | Status |
|---|---|---|---|---|---|---|
| DS-11 | `data/eval_labels.csv` / `apps/api/app/data/fixtures/` | 111 fixtures | MIT (code) / CC-BY 4.0 | Permitted | No | `CLEARED` |
| DS-12 | Copilot eval cases | 70 | Repo-authored | Permitted | No | `CLEARED` |
| DS-13 | `research/adherence.json` | 6 studies | Repo-authored summary | Permitted | No | `CLEARED` |
| DS-14 | `data/longitudinal/refill_timelines.jsonl` | 150 synthetic patients | Synthetic | Permitted | No | `CLEARED` |
| DS-15 | `data/speech_bench/en_ta_hi_slot_sentences.csv` | 250 sentences | Synthetic | Permitted | No | `CLEARED` |
| DS-16 | `data/annotation/` | sheets + protocol | Repo-authored | Permitted | No | `CLEARED` |

**Synthetic datasets must never be presented as real patient data or as evidence
of real-world performance.** No inter-annotator kappa may be claimed until two
qualified pharmacists have completed adjudication (MED-005).

---

## 2. What actually reaches a clinical decision

| Dataset | API tier | Web tier | Role |
|---|---|---|---|
| `brands.csv` | `safety/engine.py` | compiled → `tables.generated.ts` | identity resolution |
| `interactions.csv` | `engine.py` | compiled | interaction findings |
| `contraindications.csv` | `engine.py` | compiled | contraindication findings |
| `dose_caps.csv` | `safety/dosing.py` | → `dose-caps.generated.ts` | dose-limit findings |
| `qt_prolonging.csv` | `engine.py` `MOLECULE_GROUPS` | compiled | QT stack rule |
| `salad_confusables.csv` | `engine.py` | compiled | identity fragility |
| `rxnorm_molecule_map.csv` | build-time only | build-time only | molecule identity |
| `aware_class` column | `engine.py` | compiled | stewardship signal |

**Seven of these eight are blocked or pending.** That is the finding.

---

## 3. Deferred / unused datasets

`faers_pvpi_signals.csv` and `research/adherence.json` are hash-pinned in
`data/manifest.json` but are referenced by no runtime path. A hash gate over a
file with no consumer protects nothing, and neither may be counted as coverage.

---

## 4. Commercial readiness summary

| Question | Answer, measured 2026-12-27 |
|---|---|
| Datasets registered | 16 |
| Datasets with a recorded approval decision | 16 |
| Cleared outright | 7 |
| Cleared with conditions | 2 |
| Quarantined (licence forbids) | 3 |
| Pending legal review | 4 |
| **Datasets influencing clinical output that are blocked** | **7 of 8** |
| Can the product be sold today? | **No** |
| Is this an engineering blocker? | **No** — it is a commercial and legal decision (HRD-01…09) |

---

## 5. Corrections made by this register

Three claims in previously published documents were wrong, and the measurements
that corrected them are recorded here so the correction is auditable.

| Claim | Source | Measured reality |
|---|---|---|
| `salad_confusables.csv` is **CLEAR** | `docs/data/DATA_LICENSING_REGISTER.md` §1 | **Wrong.** 196 of 318 rows are FDA/ISMP-derived. The table is mixed, not clear |
| `dose_caps.csv` is **CLEAR** | `docs/data/DATA_LICENSING_REGISTER.md` §1 | **Contested.** The file is repo-authored and carries its own `source`/`review_status` columns, so "clear on the MIT grant" is arguable — but the compilation-protectability question is untested. Recorded as `PENDING_LEGAL_REVIEW`, not cleared |
| `NOTICE` is missing | `docs/data/DATA_LICENSING_REGISTER.md` §6 | **Stale.** `NOTICE` exists at the repository root and names every dataset and licence correctly. `data/LICENSES/` (full upstream licence texts) genuinely does not exist |

The two licensing documents disagreeing about `salad_confusables` is exactly the
failure mode `tools/check_dataset_approval.py` exists to prevent: a restriction
that survives in one file and is dropped in another.

---

## Change log

| Date | Change |
|---|---|
| 2026-12-27 | Initial register. 16 datasets, all measured from the shipped files. Three prior claims corrected (§5). |
