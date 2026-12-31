# DATA_LICENSING_MATRIX.md — rights as a decision table

**Document ID:** DATA-003
**Version:** 1.0
**Date:** 2026-12-27
**Companions:** `docs/DATASET_REGISTER.md` (what each dataset is),
`data/dataset_approval.json` (what each is approved for),
`tools/check_dataset_approval.py` (the enforcement)

> **Why a matrix and not prose.** A licence question is always the same four
> questions asked about one dataset: *may I use it, must I credit it, must I
> share my changes, may I redistribute it?* Written as prose, those answers get
> lost in a paragraph. Written as a grid, a reader can find the cell that blocks
> them in one look.
>
> **Nothing in this document is a legal opinion.** Every cell is a reading of a
> published licence text, recorded so that counsel can confirm or correct it.
> `legal_review: not_started` is accurate for every dataset in the repository.

---

## 1. The matrix

Legend: **Y** = permitted · **N** = prohibited · **C** = conditional (see notes) ·
**?** = not established

| ID | Dataset | Use commercially | Attribution required | Share-alike | Redistribute standalone | Derivative may be proprietary | Clinical impact |
|---|---|---|---|---|---|---|---|
| DS-01 | Brand catalogue (PMBJP + DataPack) | **?** | ? | ? | ? | ? | **Yes** |
| DS-02 | Interaction corpus (DDInter) | **N** | Y | **Y** | N | **N** | **Yes** |
| DS-03 | Contraindications (FDA + EMC + repo) | **?** | Y (EMC stratum) | N | C | ? | **Yes** |
| DS-04 | Dose ceilings (repo compilation) | **?** | N (facts) | N | C | ? | **Yes** |
| DS-05 | WHO AWaRe column | **N** | Y | **Y** | N | **N** | **Yes** |
| DS-06 | QT prolongation (CredibleMeds) | **N** (unlicensed) | Y | N | N | ? | **Yes** |
| DS-07 | RxNorm map (NLM/UMLS) | **C** | Y | N | **N** | Y | Indirect |
| DS-08 | Confusable pairs (ISMP + repo) | **?** | Y (ISMP stratum) | N | C | ? | **Yes** |
| DS-09 | FAERS / PvPI pointers | **Y** | N (US Gov work) | N | Y | Y | No |
| DS-10 | Copilot KB (MedlinePlus/NHS) | **C** | Y | N | C | Y | Explains only |
| DS-11 | Eval fixtures | **Y** | N | N | Y | Y | No |
| DS-12 | Copilot eval cases | **Y** | N | N | Y | Y | No |
| DS-13 | Adherence studies summary | **Y** | Y (per study) | N | Y | Y | No |
| DS-14 | Longitudinal synthetic | **Y** | N | N | Y | Y | No |
| DS-15 | Speech bench synthetic | **Y** | N | N | Y | Y | No |
| DS-16 | Annotation sheets | **Y** | N | N | Y | Y | No |

---

## 2. The five cells that decide whether this company can sell software

### 2.1 DS-02 — DDInter interaction corpus: NonCommercial + ShareAlike

**Cell that blocks:** *Use commercially = N*, and *Derivative may be proprietary = N*.

CC BY-NC-SA 4.0 defines NonCommercial as "not primarily intended for or directed
towards commercial advantage or monetary compensation". A subscription product is
squarely inside that. ShareAlike then requires that if you adapt the material,
you must license your adaptation under the same terms — so the curated corpus
cannot be kept proprietary.

**The trap.** Two escape routes look available and neither works:

- *"We subsetted and renamed it."* A subset of a NonCommercial corpus is still
  derived from it. Reformatting is not a new work.
- *"We only use it internally to build rules, and ship the rules."* If the rules
  encode the corpus's assertions, the rules are the derivative.

Only a licence or a different source changes this cell. This is **HRD-02**, the
largest commercial blocker in the repository.

### 2.2 DS-05 — AWaRe column: NonCommercial, and it is not a file

**Cell that blocks:** same as above, with an additional complication.

The AWaRe classification is a **column inside `data/brands.csv`**, not a separate
table. There is no file to delete. Removing it is a schema change plus a rebuild
of the compiled web dataset, and the reduced capability it leaves behind must be
disclosed rather than quietly dropped. This is **HRD-05**.

### 2.3 DS-01 — PMBJP catalogue: no licence at all

**Cell that blocks:** *Use commercially = ?* — and a question mark is not a yes.

The Jan Aushadhi catalogue publishes no open licence. Under most copyright
regimes, the absence of a grant means the default position applies: no permission.
Whether Indian government catalogue data is treated differently is a question for
counsel, not for an engineer reading a website. This is **HRD-01**, and it blocks
the *first* function in the pipeline — identity resolution.

### 2.4 DS-03 — the 571 uncited rows

**Cell that blocks:** this dataset has two problems wearing one label.

The licensing problem is that openFDA (free) and EMC SPC (publisher copyright) are
commingled with no row marker for the EMC stratum's 14 rows. The larger problem is
that **571 of 1,267 rows carry no citation tag at all**. An uncited rule cannot be
attributed to a licence, and it also cannot be checked against a source. That is
simultaneously a licensing gap and the clinical-provenance failure PR #1 reported.
This is **HRD-03**.

### 2.5 DS-06 — CredibleMeds: licensed use, unlicensed here

**Cell that blocks:** *Use commercially = N* because no licence is held.

This one is different from the others: the rights holder *will* sell a licence.
The decision is commercial (buy it, or lose the QT stack rule), and losing the
rule is a genuine safety regression, so this cell has a clinical cost as well as a
financial one. This is **HRD-06**.

---

## 3. The conditional cells, spelled out

### DS-07 — RxNorm / UMLS (`C`)

Permitted, **provided**:
1. the operating entity holds a UMLS Metathesaurus License;
2. users are registered;
3. the RxNorm attribution and UMLS notice appear in the product notices;
4. RxNorm content is not redistributed as a standalone dataset.

Condition 1 is an organisational fact the repository cannot verify. It is
recorded as **HRD-07** precisely because a document cannot prove a licence exists.

### DS-10 — Copilot knowledge base (`C`)

Permitted, **provided**:
1. MedlinePlus attribution appears wherever its content surfaces;
2. NHS-derived chunks carry the Open Government Licence attribution;
3. the **27 "other"-sourced chunks** are individually cleared or removed.

The 2,365 pack chunks are described as original paraphrases with source tags, not
verbatim extracts, which materially reduces risk for the 2,368 identified ones.
The 27 are the open item (**HRD-09**) and are the cheapest row on the whole
register to close.

---

## 4. Cross-cutting obligations

| Obligation | Where it lands | Status |
|---|---|---|
| Attribution for CC BY sources (DS-02, DS-05, DS-08, DS-10) | `NOTICE` | **Present and accurate** |
| MIT at root must not imply data coverage | `NOTICE` §"Attribution by source" | **Present** — `NOTICE` states MIT covers code only |
| Full upstream licence texts | `data/LICENSES/` | **Absent** — required to satisfy CC BY properly |
| Per-row provenance for mixed tables | DS-01, DS-03, DS-08 | **Partial** — DS-04 and DS-08 have it; DS-01 has a `source` label measured in `data/strata_register.json` (2,218/606/12) that does not reconcile with the recorded upstream counts (HRD-01); DS-03 is citation-tag partial (571 untagged, HRD-03) |
| A gate preventing silent dataset accretion | `tools/check_dataset_approval.py` | **Present** — wired into `make data-check` |
| Share-alike propagation disclosed downstream | `NOTICE` | **Present** |

The **`data/LICENSES/` gap is the one remaining engineering task** in this table:
CC BY requires that recipients receive the licence text, and a URL in a markdown
file is weaker evidence than the text itself.

---

## 5. What must never happen

1. **Never re-license the corpus under MIT.** `LICENSE` covers the software; a
   recipient receiving MIT at root without the data notice reasonably concludes
   MIT covers the data. `NOTICE` currently prevents this; keep it that way.
2. **Never describe the data asset as "owned" or "proprietary"** in investor or
   sales material while DS-02, DS-05 and DS-06 are third-party licensed.
3. **Never let an ingestion pipeline add rows without a licence entry.** The gate
   enforces this; do not bypass it with a manifest edit that has no decision.
4. **Never mark a QUARANTINED dataset CLEARED without a named decision-maker** in
   `data/dataset_approval.json`. `tools/check_dataset_approval.py` rejects a
   blocked entry that names a `decided_by`, on purpose.
5. **Never treat an approval in `--noncommercial` mode as permission to sell.**
   That mode records that a build is not being sold; it does not grant rights.

---

## 6. Status

| Question | Answer |
|---|---|
| Is the licensing position recorded accurately in-repository? | **Yes** — `sources.json`, `dataset_approval.json` and this matrix now agree, with the three historic discrepancies corrected in `docs/DATASET_REGISTER.md` §5 |
| Is any licence negotiated? | **No** |
| Can the product be sold today? | **No** — 7 of 8 clinical datasets are blocked |
| Is this an engineering blocker? | **No** — it is a commercial and legal decision |
| Does it block a medical-device QMS? | **Yes** — ISO 13485 requires controlled purchased product |

**Status: `BLOCKED` · `HUMAN_APPROVAL_REQUIRED` (HRD-01 … HRD-09).**
