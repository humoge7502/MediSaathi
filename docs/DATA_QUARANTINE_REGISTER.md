# DATA_QUARANTINE_REGISTER.md — what is blocked, and what it blocks

**Document ID:** DATA-004
**Version:** 1.0
**Date:** 2026-12-27
**Enforced by:** `tools/check_dataset_approval.py` · machine-readable source: `data/dataset_approval.json`

> **What quarantine means here.** A quarantined dataset is still in the
> repository — the tests need it, the demo needs it — but it may not ship in a
> revenue-generating build until a named human decides otherwise. Quarantine is
> not deletion. It is a record that the permission does not exist yet.
>
> **Why this file exists separately from the others.** `DATASET_REGISTER.md`
> says what each dataset is. `DATA_LICENSING_MATRIX.md` says what each licence
> permits. This file answers the only question an operator asks at release time:
> **what is switched off, and what does that cost?**

---

## 1. Currently quarantined

Seven sources. Three because a licence forbids the use; four because no
determination has been made.

| ID | Dataset | Status | Why | What it disables | Decision |
|---|---|---|---|---|---|
| DS-02 | `data/interactions.csv` | **QUARANTINED** | CC BY-NC-SA 4.0 — NonCommercial forbids a subscription product; ShareAlike forbids a proprietary derivative | **Interaction screening** — the core safety function, 9,660 pairs | HRD-02 |
| DS-05 | `aware_class` column in `data/brands.csv` | **QUARANTINED** | CC BY-NC-SA 3.0 IGO — same terms | **Antibiotic stewardship signal** | HRD-05 |
| DS-06 | `data/reference/qt_prolonging.csv` | **QUARANTINED** | CredibleMeds requires a production licence; none held | **QT-prolongation stack rule** (≥3 QT drugs) | HRD-06 |
| DS-01 | `data/brands.csv` | **PENDING** | PMBJP catalogue publishes no licence; absence is not permission | **Identity resolution** — the first step of every function | HRD-01 |
| DS-03 | `data/contraindications.csv` | **PENDING** | openFDA (free) + EMC SPC (publisher) commingled; **571 of 1,267 rows carry no citation tag** | **Contraindication screening** — hard stops | HRD-03 |
| DS-04 | `data/reference/dose_caps.csv` | **PENDING** | Compilation protectability untested | **Aggregate dose-ceiling verdicts** | HRD-04 |
| DS-08 | `data/reference/salad_confusables.csv` | **PENDING** | **196 of 318 rows** are FDA/ISMP-derived; the rest are repo-derived | **Look-alike/sound-alike fragility screening** | HRD-08 |

---

## 2. What this actually costs, in product terms

This is the table that matters for a launch decision. A quarantined dataset is
not an abstract legal note — it removes a function.

| Function | Depends on | Status if quarantine is enforced |
|---|---|---|
| Identity resolution | DS-01 | **Blocked** |
| Interaction screening | DS-02 | **Blocked** |
| Contraindication screening | DS-03 | **Blocked** |
| Dose-ceiling verdicts | DS-04, DS-06 | **Blocked** |
| Confusable-name fragility | DS-08 | **Blocked** |
| Antibiotic stewardship signal | DS-05 | **Blocked** |
| Copilot explanations | DS-10 | Available, with attribution conditions met |
| Evaluation / fixtures | DS-11, DS-12 | Available |
| Adherence research context | DS-13 | Available |
| Synthetic timelines, speech bench | DS-14, DS-15 | Available |
| Annotation tooling | DS-16 | Available |

**Seven of the eight functions that touch a clinical decision are blocked.**

That is the honest state. It is not a bug to be worked around; it is a
commercial and legal position that has to be resolved before the product can be
sold.

---

## 3. What quarantine does *not* mean

Three misreadings worth naming, because each one would be a safety problem.

**It does not mean the software is broken.** Every test passes. `make test`,
`make web-check` and `make data-check` are green with these datasets loaded. The
engine works. What is missing is the right to ship it.

**It does not mean the datasets can be silently dropped in a commercial build.**
Removing `interactions.csv` does not produce a safe product — it produces a
product that returns "no documented interaction" for every pair, which reads to a
clinician as *clean*. A reduced-capability build must **disclose the reduction**,
not merely omit the check. That is the same failure as hazard H-02.

**It does not mean the quarantine is permanent.** DS-06 is available for
purchase. DS-02 has five resolution options already analysed in
`docs/data/DATA_LICENSING_REGISTER.md` §4. DS-08 can ship its 122 repo-derived
rows today if someone decides to.

---

## 4. How the quarantine is enforced

The gate is not advice; it is executable.

```bash
# CI gate — the record must be complete and self-consistent
python tools/check_dataset_approval.py --structural-only

# Release gate — may this ship in a revenue-generating build?
python tools/check_dataset_approval.py

# Research/demo — NonCommercial tolerated, undetermined never
python tools/check_dataset_approval.py --noncommercial
```

| Mode | Today's result | Wired into |
|---|---|---|
| `--structural-only` | **PASS** (record complete, 4 warnings) | `make data-check` |
| commercial | **FAIL** — 7 violations, 7 clinical functions blocked | run manually before a commercial release |
| `--noncommercial` | **FAIL** — 4 violations (the undetermined licences) | run manually before a pilot |

**Why the commercial verdict is not in CI.** It fails today, and it will keep
failing until a human makes a licensing decision. A permanently-red CI job is a
job people stop reading — and then the day it goes red for a *new* reason, nobody
notices. CI enforces the record's integrity; the release operator runs the
shipping verdict. `apps/api/tests/test_dataset_approval.py::test_commercial_mode_fails_today`
pins the current failure so it cannot be quietly cleared.

---

## 5. Unblocking conditions

Each row lists the smallest action that would move it out of quarantine. None of
these is an engineering action.

| Dataset | Smallest unblocking action | Who | Engineering follow-up |
|---|---|---|---|
| DS-06 | Buy the CredibleMeds production licence | Founder | None — cite the licence in `NOTICE` |
| DS-02 | Choose among the five options in the licensing register §4 | Founder + counsel | Rebuild corpus or re-point the loader |
| DS-05 | Request WHO permission, or drop the column | Founder | Schema change + dataset rebuild |
| DS-08 | Decide to ship only the 122 repo-derived rows | Counsel | Filter by `type` (columns already exist) |
| DS-01 | Obtain written PMBJP terms, or add row provenance | Founder | Add provenance column, split the table |
| DS-03 | Attribute or delete the 571 uncited rows | Clinical lead | Regenerate the table from attributed rows |
| DS-04 | Obtain an opinion on compilation protectability | Counsel | None |

**Two of these (DS-08, DS-01) have engineering work that can start immediately
and needs no permission** — filtering an existing column, and adding a provenance
column so a later split is possible. They are not started because the *decision*
to reduce capability is not an engineering decision.

---

## 6. Change log

| Date | Change |
|---|---|
| 2026-12-27 | Initial register. Seven sources quarantined or pending; function-level impact measured; enforcement wired into `make data-check`. |
