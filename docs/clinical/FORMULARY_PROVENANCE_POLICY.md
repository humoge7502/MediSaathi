# Formulary Provenance Policy

**Document ID:** CLIN-010
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — policy specified; **not operating.** No rule in the corpus carries the provenance this policy requires
**Date:** 2026-12-26

> **The policy exists; the practice does not.** The corpus has *corpus-level*
> provenance — a hash-pinned manifest naming upstream sources — and no *rule-level*
> provenance. Under this policy, every one of the 9,660 interaction rows and 1,267
> contraindication rows is currently non-conforming. That is the honest state.

---

## 1. Why rule-level provenance is not optional

A clinician reading a finding will ask two questions, in this order:

1. **"Is this true?"** — answered by the source.
2. **"Who says so, and when?"** — answered by the provenance.

The engine currently answers neither at the individual-finding level. It shows the source *name* attached to the row, and nothing about which version of that source, which edition, when it was reviewed, or who approved it entering the clinical decision path.

For a regulated device this is disqualifying: a manufacturer must be able to demonstrate that every input to a clinical function is under control, current, and traceable. A corpus with only a file hash cannot do that.

---

## 2. The provenance record every rule must carry

| Field | Definition | Required | Current state |
|---|---|---|---|
| **Rule ID** | Stable unique identifier, never reused | Yes | **Absent** |
| **Rule version** | Increments on any semantic change | Yes | **Absent** |
| **Clinical domain** | Interaction / contraindication / dose / duplicate / QT | Partial — implied by table | Implicit only |
| **Source** | The named upstream reference | Partial — column present | Present as free text |
| **Source licence** | The licence governing that source | Yes | **Absent per row** |
| **Source publication / version** | Edition, date, or version string | Yes | **Absent** |
| **Effective date** | When the rule became clinically valid | Yes | **Absent** |
| **Clinical rationale** | In clinical language, why the rule exists | Partial — mechanism text | Present for interactions only |
| **Severity** | Through the severity law | Yes | Present |
| **Applicability conditions** | When the rule applies | Partial | Implicit in the rule shape |
| **Exclusion conditions** | When it must not fire | **Absent** | **Absent** |
| **Required patient context** | What must be known for the rule to be meaningful | **Absent** | **Absent** |
| **Missing-data behaviour** | What happens when required context is absent | Partial — gap reporting exists | Not per rule |
| **Test case** | A concrete case proving the rule fires | Partial | Suite exists; not per rule |
| **Reviewer status** | Who clinically approved it | **Absent** | **Absent** — no reviewer exists |
| **Approval history** | When, by whom | **Absent** | **Absent** |
| **Change history** | What changed and why | **Absent** | **Absent** |
| **Review / expiry date** | When it must be re-examined | **Absent** | **Absent** |

**Nine of eighteen fields exist in some form; six are entirely absent.**

---

## 3. The evidence hierarchy

Not all sources are equal, and the corpus currently treats them as if they were.

| Tier | Source type | May enter the clinical path? | Example |
|---|---|---|---|
| **1** | Regulatory label / SPC with explicit contraindication wording | Yes, with citation | openFDA SPL, EMC SPC |
| **2** | Peer-reviewed reference with stated evidence grading | Yes, with citation | Established interaction compendia |
| **3** | Curated database with documented methodology | Yes, with attribution | The DDInter-derived corpus |
| **4** | Secondary compilation without stated methodology | **Only with disclosure** | Aggregated secondary sources |
| **5** | Repository-authored inference ("templated") | **No** — must not fire as a clinical finding | DataPack pharmacology-templated rows |
| **6** | Unsourced or unverifiable | **No** | — |

### 3.1 The Tier-5 problem in the current corpus

`sources.json` describes the interaction table as "DDInter 2.0 corpus … UNION DataPack pharmacology-templated pairs", and says the DataPack "wins on overlap for richer mechanism and management text."

**Templated pairs are repository-authored clinical assertions.** Under this policy they are Tier 5 and must not produce a finding as though they were sourced. Today they do, indistinguishable from Tier-3 rows.

This is the most consequential provenance defect in the corpus, because it means a portion of the clinical output rests on inference the company made rather than on evidence it cited.

**Remediation:** tag every row with its tier, and either (a) exclude Tier 5 from the clinical path, or (b) display it with an explicit "repository-derived, not from a published source" disclosure. Option (b) preserves coverage at the cost of visible honesty; option (a) is safer.

---

## 4. Corpus-level provenance (what does exist)

| Control | State |
|---|---|
| Manifest of 22 files with sha256 | **Implemented** — `data/manifest.json` |
| Source registry with licences | **Implemented** — `data/sources.json` |
| Per-source row counts | **Implemented** — and one was found overstated (9,673 recorded vs 9,660 actual) |
| Retrieval dates | **Implemented** — per source |
| Redistribution status per source | **Implemented** — and it records the blocking NonCommercial finding |
| Effective date of the corpus | **Absent** as a single version |
| Change log between corpus versions | **Absent** |

**This is unusually good corpus-level provenance and it is not sufficient.** It proves the bytes are the reviewed bytes; it does not prove any individual rule is current.

### 4.1 The overstated count

`sources.json` recorded 9,673 interaction pairs; the file holds 9,660. The discrepancy was found by measurement, not by the register correcting itself. That is an argument for measuring every count rather than trusting the metadata — a discipline worth keeping.

---

## 5. Currency and expiry

| Requirement | Current state |
|---|---|
| Every rule has a review-by date | **Absent** |
| Rules past expiry are flagged and downgraded | **Absent** |
| A published new edition triggers review | **No process** |
| A withdrawal or safety alert triggers immediate review | **No process** |

**Without expiry, a superseded rule persists silently** and a clinician cannot tell whether a finding reflects current evidence or a 2020 compilation.

---

## 6. Sourcing constraints

| Constraint | Rationale |
|---|---|
| No verbatim copying from a proprietary database | Copyright; and the licence position forbids it |
| No scraping where terms prohibit it | Legal |
| No redistribution of NonCommercial content in a commercial product | **Currently violated by the shipped corpus** |
| Attribution preserved per licence | CC BY requires it |
| ShareAlike propagation understood for derivatives | **Currently unresolved** |

---

## 7. The provenance workflow this policy requires

| Step | Action | Who | Exists |
|---|---|---|---|
| 1 | Identify the clinical assertion | Pharmacist | **No** |
| 2 | Locate the highest-tier source that states it | Pharmacist | **No** |
| 3 | Record source, version, effective date, licence | Pharmacist | **No** |
| 4 | Write the rationale in clinical language | Pharmacist | **No** |
| 5 | Define applicability and exclusion conditions | Pharmacist | **No** |
| 6 | Declare required context and missing-data behaviour | Pharmacist | **No** |
| 7 | Write a test case | Engineer | Partial |
| 8 | Clinical approval and signature | Clinical Lead | **No** |
| 9 | Register with ID and version; activate | Engineer | **No** |
| 10 | Set review-by date | Clinical Lead | **No** |

**Steps 1, 2, 4, 5, 6, 8 and 10 require a clinical professional who does not exist. The policy cannot be operated by engineering alone.**

---

## 8. Remediation plan

| Phase | Action | Dependency |
|---|---|---|
| 1 | Tag every existing row with its evidence tier | Engineering (can start now) |
| 2 | Exclude or disclose Tier-5 rows | Clinical Lead decision |
| 3 | Add rule ID and version to the schema | Engineering |
| 4 | Backfill source, version, effective date where the upstream records it | Pharmacist |
| 5 | Add reviewer and approval fields | Clinical Lead |
| 6 | Establish the review-by cycle | Clinical Lead |
| 7 | Re-source or retire rows that cannot meet Tier 3 | Pharmacist + licence resolution |

**Phase 1 is entirely within engineering control and is the correct first move**, because tagging makes the Tier-5 problem measurable rather than estimated.

---

## 9. Status summary

| Requirement | State |
|---|---|
| Rule-level provenance | **Absent** |
| Rule IDs and versions | **Absent** |
| Evidence tier tagging | **Absent** |
| Reviewer attribution | **Absent** |
| Expiry / review dates | **Absent** |
| Corpus-level manifest and hash gate | **Implemented and working** |
| Source licence registry | **Implemented, and records a blocking finding** |
| Policy operating | **No** |
| Conforming rules | **0 of 10,927** |

**Every clinical rule in the shipped corpus is non-conforming to this policy.** The policy is written so that conformance has a definition; achieving it requires a clinical team and a licence resolution, neither of which exists.
