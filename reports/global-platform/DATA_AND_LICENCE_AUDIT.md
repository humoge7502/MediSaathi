# Data & Licence Audit — MediSaathi

**Report ID:** AUDIT-006
**Audit date:** 2026-12-24
**Base commit:** `6a56decda0a43b364cac050a4076baccbc6aed90` (`master`)
**Audit branch:** `claude/medisaathi-global-platform`
**Method:** each finding traces to a file read or a command run in this checkout. Every count below was recomputed from the shipped file, not quoted from `sources.json`.

---

## 0. Executive finding — the code is licensable, the data is not

`LICENSE` is MIT, 28 lines, granted over "the Software". It carves out nothing for `data/`. No `NOTICE`, `ATTRIBUTION`, `THIRD-PARTY` or data-licence file exists anywhere in the tree — verified: `git ls-files | grep -iE 'license|licence|notice|attribution|third.?party'` returns **`LICENSE` only**.

Meanwhile the two tables that carry the safety plane's clinical content derive from upstream sources whose licences forbid commercial use:

| Table | Rows | Upstream | Upstream licence |
|---|---|---|---|
| `data/interactions.csv` | 9,660 | DDInter 2.0 | **CC BY-NC-SA 4.0** |
| WHO AWaRe classification | 67 antibiotics | WHO AWaRe book 2023, ISBN 978-92-4-006238-2 | **CC BY-NC-SA 3.0 IGO** |
| `data/reference/qt_prolonging.csv` | 27 in-plane | CredibleMeds-category equivalent | `sources.json`: **"needs production license"** |
| `data/brands.csv` | 2,836 | Jan Aushadhi PMBJP catalogue + Indian market brands | Government open data; terms **not recorded in-tree** |

`sources.json` states the position in its own words:

> `"note": "DDInter used as coverage pattern (CC BY-NC-SA 4.0, non-commercial); CredibleMeds categories need production license; no CIMS/MIMS/Stockley/BNF verbatim; no patient data."`

**Two independent legal defects, not one.** *NonCommercial* forbids the paid SaaS model outright. *ShareAlike* additionally obliges any derivative work to carry the same licence — so the encumbrance survives even a non-commercial redistribution, and cannot be laundered by re-licensing the repository.

**MIT on the code does not cure either.** A recipient of this repository receives an MIT `LICENSE` at root and no data notice; the natural reading is that MIT covers everything shipped. That creates a redistribution risk that is *created by the repository*, not merely inherited by it.

**This blocks the stated business model** — Enterprise SaaS + medication-intelligence APIs + enterprise licensing. It must be resolved before any commercial deployment, any paid pilot, or any fundraising representation that the data asset is owned, clean, or licensable.

**Status:** `BLOCKED`. **`HUMAN_APPROVAL_REQUIRED`** — the choice of replacement source is a commercial and legal decision, not an engineering one.

---

## 1. What the safety plane actually reads

Measured by tracing every path reference in both safety planes:

| Table | API tier | Web tier | Role |
|---|---|---|---|
| `data/brands.csv` | `safety/engine.py:131` | compiled → `tables.generated.ts` | brand → molecule |
| `data/interactions.csv` | `engine.py:144` | compiled | interaction rules |
| `data/contraindications.csv` | `engine.py:149` | compiled | contraindication rules |
| `data/reference/dose_caps.csv` | `safety/dosing.py:65` | compiled → `dose-caps.generated.ts` | daily maxima |
| `data/reference/qt_prolonging.csv` | referenced | referenced | QT risk |

**Five tables.** Every deterministic decision traces to one of them. Everything else in `data/` is build-time input, test fixture, or — in two cases — unread.

### 1.1 Hash-pinned but consumed by nothing

| File | Manifest entry | Runtime refs | Build refs | Content stranded |
|---|---|---|---|---|
| `data/reference/faers_pvpi_signals.csv` | `manifest.json:52` | **0** | **0** | 148 banded signal pointers + PvPI mapping |
| `data/reference/adherence_studies.json` | `manifest.json:44` | **0** | **0** | 8 structured studies with n/measure/rate/CI |

Verified by repo-wide search across `.py`, `.ts`, `.mjs`, `.js`, `.json` and `tools/`. Both are named **only** in `sources.json`, `manifest.json` and `datapack_manifest.json` — provenance records describing themselves.

**Clinical consequence:** a pharmacovigilance signal table in a medication-safety repository invites the reasonable assumption that signals inform verdicts. **They do not.** A reviewer, investor or regulator reading `sources.json` would conclude otherwise. That inference must be foreclosed explicitly, not left standing.

**Integrity consequence:** a hash gate over a file with no consumer protects nothing. It is harmless to keep but must never be counted as coverage.

### 1.2 The provenance counts do not reconcile

`sources.json` asserts `"2836 brands / 9673 pairs / 1272 rules / 2395 KB chunks / 111 fixtures / 70 copilot evals"`.

Measured directly from the shipped file: **`data/interactions.csv` contains 9,660 rows.**

**A 13-pair overstatement.** Small in absolute terms, but it is an *unverified published count* in the one file that exists to establish provenance. In a diligence process every number in `sources.json` becomes a representation; one that fails arithmetic on inspection casts doubt on the rest. The fix is either regenerate the count from the file or move the count into a test that fails when the file and the claim diverge.

---

## 2. Provenance quality of the interaction corpus — corrected

Counted from `data/interactions.csv` (columns: `molecule_a`, `molecule_b`, `severity`, `mechanism`, `source`):

| `source` value | Rows | Share |
|---|---|---|
| `DDInter 2.0 (level Moderate)` | 4,967 | 51.4% |
| `DDInter 2.0 coverage pattern (CC BY-NC-SA 4.0); mechanism/management authored from label-level pharmacology` | 3,084 | **31.9%** |
| `DDInter 2.0 (level Major)` | 1,089 | 11.3% |
| `DDInter 2.0 (level Minor)` | 499 | 5.2% |
| `DDInter` (no level) | 17 | 0.2% |
| `BMJ` | 3 | 0.03% |
| `Stockley` | 1 | 0.01% |
| **Total** | **9,660** | |

Correcting an arithmetic error carried in an earlier draft: DDInter-labelled rows total **6,572** (68.0%) — 4,967 + 1,089 + 499 + 17 — not 9,639. The 3,084 coverage-pattern rows bring the DDInter-*derived* total to 9,656 (99.96%), but they are not DDInter data and must not be counted as such.

### 2.1 The 3,084 authored rows (31.9%)

These are **original assertions generated for this repository** — the `source` field says so plainly — under a coverage pattern derived from DDInter. No per-row citation, no reviewer, no approval record, no effective date.

Their clinical standing: `DOCUMENTED_ONLY`.
Their licence standing: **cleanest in the corpus** — owned outright, no upstream encumbrance.

That inversion is the most commercially useful fact in this audit. The third of the corpus that is weakest *clinically* is the only third that is unambiguously *ownable*. Clip the other two-thirds and you have a small, clean, ownable asset; keep them and you have a large asset you cannot sell.

### 2.2 One row cites Stockley — a direct contradiction

```
Stockley: 1
```

`sources.json` asserts **"no CIMS/MIMS/Stockley/BNF verbatim"**. A row whose `source` field reads `Stockley` contradicts that assertion.

Either the row is mislabelled (a data-quality defect) or Stockley content is present (a **third licence problem**, on top of DDInter and WHO — Stockley's is a proprietary subscription database, and verbatim use is a straightforward infringement).

This must be resolved by inspection, not inference. It cannot be left as an open contradiction between two files in the same repository.

### 2.3 Severity mapping is asserted, never enforced

`sources.json` records `Minor->mild / Moderate->moderate / Major->severe`. No test references this mapping. A future edit that collapses or renames a severity band would pass both suites.

For a field that determines whether a finding is shown as severe, an unenforced mapping is an integrity gap — and a cheap one to close.

---

## 3. Stale artefacts inside the gated tree

Five backup files are tracked and **not** gitignored (`.gitignore` has no `*.bak` or `*.before-*` rule — verified):

```
data/brands.csv.bak
data/contraindications.csv.bak
data/interactions.csv.bak
data/reference/dose_caps.csv.before-dose-caps-merge
data/reference/rxnorm_molecule_map.csv.before-molecule-normalize
```

**None appears in `data/manifest.json`** (22 entries; zero backup artefacts). They sit **outside every integrity gate**.

That is the more dangerous arrangement, not the safer one. `dose_caps.csv.before-dose-caps-merge` lives in the same directory as the gated `dose_caps.csv`, in the one table where a stale value changes a **maximum daily dose**. A tool, a refactor or a hand-edit that resolves the wrong filename produces a clinically different cap while `make data-check` reports green — because the gate never looked at the file.

**Withdrawal requires approval, not assumption.** Removing tracked files touches the mission's prohibition on deleting "existing reports, research records, evaluation artefacts or historical experiments". These are merge scratch files, not research records — but the distinction is a human call, so it is recorded here as `HUMAN_APPROVAL_REQUIRED` rather than acted on unilaterally.

---

## 4. Identity and terminology data

| File | Content | Consumed | Licence position |
|---|---|---|---|
| `rxnorm_molecule_map.csv` | 386 molecules (273 RxCUI, 113 `needs_rxnav_lookup`) | build-time | RxNorm / NLM — use permitted, **attribution required** |
| `salad_confusables.csv` | 318 pairs | build-time, archived | FDA/ISMP-pattern + **edit-distance generated** |
| `molecule_aliases.csv` | — | build-time | authored in-repo |
| `molecule_merges.csv` | — | build-time | authored in-repo |
| `pmbjp_molecule_repairs.csv` | — | build-time | authored in-repo |
| `molecule_identity_reach.json` | — | test-time | authored in-repo |

**No RxNorm attribution exists.** NLM terms require attribution wherever RxNorm-derived content is redistributed. MIT does not discharge it. This is a one-file fix with no decision attached.

**The SALAD table is not a SALAD table.** Its own provenance records "FDA/ISMP-pattern + in-formulary + edit-distance", i.e. a majority of pairs are synthesised by string distance rather than drawn from a published confusables list. That is a legitimate technique. It must never be described as a validated look-alike/sound-alike data set, and any deck or proposal that does so is making a false claim about provenance.

---

## 5. Patient data

**None present.** All fixtures synthetic; `sources.json` records `"no patient data"`; the 150-patient refill corpus is explicitly synthetic with a note that real cohorts need ICMR data-sharing approval. `apps/web/db/custom.db` is gitignored via `*.db`.

**Status:** `NOT_APPLICABLE` today. It becomes a DPDP Act 2023 / ABDM question at the first real-patient deployment — and that gate is not implemented, because there is no authentication and no tenancy (`SECURITY_GAP_REGISTER.md` SEC-001, SEC-002).

---

## 6. Remediation options, with true costs

There is no free path. Each option is stated with what it actually costs and what it actually buys.

### Option A — Resolve the commercial licence (BLOCKING)

| Route | What it buys | Cost | Residual risk |
|---|---|---|---|
| **A1** Buy commercial rights from DDInter | Fastest; keeps the corpus | Contractual, unknown | Publisher may not offer commercial terms |
| **A2** Licence a commercial interaction database and replace `interactions.csv` | Deployable product; removes the 31.9% authored problem at the same time | L + recurring fee | Vendor lock-in; per-seat pricing |
| **A3** Clean-room rebuild from primary labels (FDA SPL, EMC SPC, CDSCO) with a named reviewer per row | A genuinely owned clinical asset — the only route supporting an internationally licensed platform | XL | Years of pharmacist time |

**Recommendation:** A2 for the near term (fastest honest path to revenue), A3 as the long-term moat and the actual defensibility story. A1 is worth one enquiry before either, because if it succeeds it is cheapest by an order of magnitude.

### Option B — Retire or wire the orphaned tables

**(a) Retire** both from `data/manifest.json` and mark them archived reference with no consumer in `sources.json`. Cost: S. Honest minimum.
**(b) Wire** `faers_pvpi_signals.csv` into a signal-surfacing rule. Cost: M. **Requires clinical sign-off**, and must never convert a signal pointer into a contraindication or a verdict.

**Recommendation:** (a) now. (b) only under clinical governance, and only after CLN-003 (rule provenance) exists to record the approval.

### Option C — Clear the ungated artefacts

Untrack the five `.bak`/`.before-*` files, add `*.bak` and `*.before-*` to `.gitignore`, and add a manifest test asserting no file under `data/` is both ungated and dose-bearing. Cost: S. **`HUMAN_APPROVAL_REQUIRED`** for the untracking (see §3).

### Option D — Close the cheap integrity gaps

Add a `NOTICE` file (RxNorm/NLM attribution; WHO AWaRe attribution; DDInter attribution if any NC material is retained for non-commercial use). Cost: S.
Add a test enforcing the severity mapping. Cost: S.
Regenerate the counts in `sources.json` **from the files**, or move them into a test that fails on divergence. Cost: S.
Resolve the `Stockley` row by inspection. Cost: S.

**Do all four now.** None requires a decision, all four remove diligence findings.

---

## 7. Findings register

| ID | Finding | Evidence | Severity | Status |
|---|---|---|---|---|
| DATA-001 | Code MIT, dominant data CC BY-NC-SA 4.0 — commercial use forbidden, ShareAlike propagates | `LICENSE`; `sources.json` interactions/aware; `interactions.csv` source column | **CRITICAL** | `BLOCKED` |
| DATA-002 | 3,084 of 9,660 rows (31.9%) repo-authored, uncited, unreviewed | `interactions.csv` recomputed | **HIGH** | `DOCUMENTED_ONLY` |
| DATA-003 | One row cites Stockley, contradicting `sources.json` "no Stockley verbatim" | `interactions.csv`; `sources.json` | **HIGH** | `BLOCKED` |
| DATA-004 | Five `.bak`/`.before-*` artefacts tracked, ungated, incl. pre-merge `dose_caps.csv` | `git ls-files`; `manifest.json` (22 entries, 0 backups); `.gitignore` | **HIGH** | `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` |
| DATA-005 | `sources.json` claims 9,673 pairs; file holds 9,660 | recomputed row count | **MEDIUM** | `DOCUMENTED_ONLY` |
| DATA-006 | `faers_pvpi_signals.csv` hash-pinned, zero consumers | repo-wide search: 0 runtime, 0 build | **MEDIUM** | `DOCUMENTED_ONLY` |
| DATA-007 | `adherence_studies.json` hash-pinned, zero consumers | repo-wide search: 0 | **MEDIUM** | `DOCUMENTED_ONLY` |
| DATA-008 | No attribution notice for RxNorm/NLM, WHO, DDInter | `git ls-files` → `LICENSE` only | **MEDIUM** | `BLOCKED` (trivial fix) |
| DATA-009 | Severity mapping asserted in prose, no test | no test references the mapping | **MEDIUM** | `DOCUMENTED_ONLY` |
| DATA-010 | SALAD table is majority edit-distance generated | `sources.json` salad key | **MEDIUM** | `DOCUMENTED_ONLY` |
| DATA-011 | CredibleMeds QT categories need a production licence | `sources.json` qt key | **HIGH** | `BLOCKED` |
| DATA-012 | PMBJP brand catalogue terms not recorded in-tree | `sources.json` brands key records source, not terms | **MEDIUM** | `DOCUMENTED_ONLY` |
| DATA-013 | No per-rule reviewer, approval record or effective date | only `dosing.py` `basis` | **HIGH** | `BLOCKED` — CLN-003 |

---

## 8. What a reviewer should conclude

**Sound.** The five tables the plane reads are integrity-gated and hash-verified — 22/22 manifest entries match the bytes on disk, re-verified this session after the line-ending fix. No patient data is present. Provenance is documented rather than hidden, and `sources.json` names the non-commercial encumbrance rather than obscuring it.

**Not sound.** The licence position blocks the business model, on two independent grounds (NC and SA), and the repository's own MIT root licence worsens it by implying the data is covered. **No clinical rule has been reviewed by a clinician**; a third of the interaction corpus is original assertion rather than sourced fact. Integrity gates do not cover the directory where a stale dose cap would do the most harm.

**The one-sentence version.** The data is traceable and honestly labelled, which is the foundation a clinical validation programme and a licensing negotiation can both be built on — and that is a genuinely different thing from being validated or being owned.

---

**Sign-off:** none. This document makes no clinical, regulatory or compliance claim. `DATA-001` and `DATA-011` require a founder decision before any commercial deployment.
