# Deterministic Safety Engine — Specification

**Document ID:** CLIN-004
**Version:** 1.0
**Status:** Specification `IMPLEMENTED_AND_TESTED` for the described behaviours; clinical validation `EXTERNAL_VALIDATION_PENDING`
**Date:** 2026-12-26
**Author:** founding engineering function

> **What this document is.** The specification of the safety engine as it is
> actually implemented, cross-checked against the source. Where the implementation
> does not meet the specification, the gap is named in §9 rather than smoothed
> over. This is a description of a working deterministic engine, not a claim that
> its rules are clinically validated.

---

## 1. The architectural law

> **The model reads. Validated rules decide. Qualified professionals review.**

This is not a slogan; it is an enforcement boundary with three properties that are
testable:

1. **No network in the decision path.** The engine performs no I/O. Given the same
   inputs and the same corpus version it produces the same findings. This is what
   makes H-05 (silent suppression) controllable and what allows the engine to
   serve during an identity-provider outage.
2. **No model call inside the engine.** Extraction may be model-based; the
   decision is not. A model cannot add, remove or downgrade a finding.
3. **Every finding traces to a rule and a source.** A finding without provenance
   is a defect, not a warning.

### 1.1 Why determinism is a safety property, not a performance one

A probabilistic engine cannot be regression-tested: you cannot assert that a
specific prescription produces a specific finding if the engine may answer
differently tomorrow. The frozen evaluation suite, the severity law, and the
crossover parity between the Python and TypeScript tiers all depend on
determinism. Removing it would not degrade the product; it would remove the
ability to know whether the product is correct.

---

## 2. Rule families implemented

| Family | Rule shape | Corpus | Severity source |
|---|---|---|---|
| Drug–drug interaction | Molecule pair → mechanism, management, severity | `data/interactions.csv`, **9,660 pairs** | DDInter severity mapped through the severity law |
| Contraindication | Molecule × condition code → rationale | `data/contraindications.csv`, **1,267 rules**, 43 condition codes | Label-derived |
| Duplicate ingredient / therapy | Shared active ingredient across the medication list | Derived from `data/brands.csv`, **2,836 rows** | Structural, not sourced |
| Combination-product duplication | Overlap of ingredients across combination products | Derived (130 combination rows) | Structural |
| Daily dose limit | Molecule → maximum daily dose | `data/reference/dose_caps.csv`, **305 molecules** | Published maxima |
| QT prolongation | Molecule ∈ QT-risk set | `data/reference/qt_prolonging.csv`, **47 rows** | Category-based |
| Unsupported identity | Molecule not in corpus | Structural | N/A — produces an explicit state |
| Missing context | Required context absent | Structural | N/A — produces a gap |
| Conflicting context | Declared contexts contradict | Structural | N/A |

### 2.1 What the engine does **not** implement

Recorded because absence is a design decision that must survive feature pressure:

- **No dose recommendation.** It compares against a maximum; it never proposes a dose.
- **No weight-based dosing.** No weight input exists.
- **No renal or hepatic adjustment.** No eGFR/CrCl input exists, no hepatic context codes.
- **No pregnancy or lactation rules.** No pregnancy context in the condition set.
- **No age-specific dose rules.** `ageYears` is stored; no dose rule consumes it.
- **No cumulative-dose tracking across time.**
- **No route-specific rules.**
- **No release-characteristic rules** (e.g. modified-release).

These absences are the reason the population limits in `INTENDED_USE.md` §5 exist.
The two must be kept consistent: adding one of these rules changes the intended
population, which changes the regulatory posture (see `US_REGULATORY_ASSESSMENT.md`
§3.1 on how a weight input would change the CDS analysis).

---

## 3. The severity law

Severity is not free text and is not model-chosen. Source terms are mapped to a
fixed enum, and the mapping is tested.

| Source vocabulary | Engine severity |
|---|---|
| DDInter *Major* | `severe` |
| DDInter *Moderate* | `moderate` |
| DDInter *Minor* | `mild` |

**Properties the law must hold** (and which the test suite asserts):

1. A finding's severity is a function of its rule, never of the request.
2. A model cannot downgrade a severity.
3. Every severity in the output enum is reachable from at least one real rule —
   no decorative severity levels.
4. The severity of a finding does not change between the Python and TypeScript
   tiers for the same input. This is what the parity harness enforces.

### 3.1 Why the law matters to patient safety

An earlier defect in this repository allowed a source the repository explicitly
excludes to influence severity attribution. The fix was not a data change; it was
a rule about which sources may carry severity at all. That class of defect —
severity drifting because the mapping was implicit — is what the law prevents.

---

## 4. Uncertainty handling

The engine has exactly three ways to express uncertainty, and no way to express
false confidence.

### 4.1 Explicit states

| State | Meaning | Rendered as |
|---|---|---|
| `UNKNOWN_IDENTITY` | A medicine line could not be resolved to a corpus molecule | An explicit unresolved item; the plan is blocked until reviewed |
| `MISSING_CONTEXT` | A rule requires a context the patient has not declared | A visible gap naming the context |
| `AMBIGUOUS_IDENTITY` | More than one clinically non-equivalent candidate survived | A confirm-queue item with all candidates |

### 4.2 The hard rule this enforces

**Missing data is never converted into a negative finding.** If renal function is
unknown, the engine must not report "no renal contraindication". It reports that
the check could not be performed. Every rule that needs a context declares that
need, and the engine reports the gap rather than silently skipping the rule.

This is tested. `test_safety_v2.py` and the refusal tests assert that a missing
context produces a gap, not a clean result.

### 4.3 Why this is the single most important behaviour

A false negative in a safety checker is invisible. The clinician sees no warning,
infers safety, and proceeds. The system has converted *absence of evidence* into
*evidence of absence*, which is the most dangerous failure mode a clinical system
can have. Every design decision that feels like friction — blocking the plan,
refusing to answer, showing a gap — exists to prevent exactly this.

---

## 5. Provenance

Every finding carries, at minimum:

| Field | Purpose |
|---|---|
| Rule identity | Which rule produced it |
| Source | The upstream reference |
| Source version | Which snapshot of the corpus |
| Severity | Through the severity law |
| Mechanism / rationale | Why the rule fires, in clinical language |
| Management text | What the reference says to do |

### 5.1 Known provenance gaps

| Gap | Consequence |
|---|---|
| **No per-rule unique identifier or version** | A rule cannot be individually versioned, activated, deactivated or rolled back. This is the largest gap against the rule-registry requirement. |
| **No reviewer identity on rules** | No rule has been clinically signed. The corpus was assembled by engineering. |
| **No effective date or review date per rule** | Rules cannot expire, so a stale rule persists silently. |
| **No approval history or change history per rule** | The audit trail is at the corpus level (`data/manifest.json`), not the rule level. |

These are recorded in `CLINICAL_GAP_REGISTER.md` and are the substance of the
Phase-4 work ("rule registry with provenance and versioning"). The engine
currently has *corpus-level* provenance, which is necessary but not sufficient for
a regulated device.

---

## 6. Determinism and parity

### 6.1 The two-tier problem

The safety plane exists in two implementations: Python (`apps/api/app/safety/`)
and TypeScript (`apps/web/src/lib/safety/`). The web tier compiles the CSVs into
generated tables at build time.

**Two implementations of one clinical law is a defect generator.** They can
diverge, and a divergence means the same prescription yields different findings
depending on which service answered.

### 6.2 The control

A parity harness (`tools/parity_v4.py` … `parity_v8.py`, `eval/parity/`) runs both
implementations over a shared corpus and asserts agreement. The parity result is a
release gate: disagreement blocks release.

### 6.3 Honest status

The parity harness exists and is exercised by the test suite. The **164/164
corpus-law-v12 claim from the README was not re-executed during this work
programme** and is therefore `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED`. Running it
is a Phase-1/4 task. Until it is run in CI on every change, parity is a tested
property at a point in time, not a continuously enforced one.

---

## 7. Failure behaviour

| Failure | Behaviour | Why |
|---|---|---|
| Corpus file missing or malformed | Engine refuses to start; no partial corpus | A partial corpus silently reduces coverage |
| Extraction returns nothing | Verdict `refused`, with the reason recorded | Refusal is a designed success state |
| Stored JSON unreadable | 409 with the repair named; row untouched | Silent `[]` would re-screen without the patient's declared context |
| Safety plane throws | Request fails closed; no findings presented as clean | See H-05 |
| Database unavailable during auth | Request refused (401/500), never anonymous | A database error is not evidence of entitlement |

---

## 8. Coverage

### 8.1 Measured corpus

| Dimension | Count |
|---|---|
| Brand rows | 2,836 |
| Distinct molecules (post-split) | 583 (625 as written, including combination components) |
| Interaction pairs | 9,660 |
| Contraindication rules | 1,267 |
| Condition codes | 43 |
| Dose-cap molecules | 305 |
| QT-risk entries | 47 |

### 8.2 The coverage question that matters

The corpus covers 583 molecules. The Indian market carries a far larger number of
marketed formulations. **Coverage is therefore a first-order clinical limitation,
not a footnote.** An interaction between two molecules outside the corpus is not
detected, and the user is not told that the pair was unexamined.

This is H-02 in the risk file, and the only honest mitigations are (a) an explicit
corpus-coverage disclosure in the UI, and (b) a measured coverage report per
release. **Disclosure does not exist yet.**

### 8.3 Rules that cannot fire

A rule whose condition can never be satisfied is dead code that inflates a
coverage number. The repository's audit found two hash-pinned data files
(`faers_pvpi_signals.csv`, `adherence_studies.json`) that no runtime path reads —
provenance records describing themselves. They must never be counted as coverage.

---

## 9. Specification-to-implementation gaps

Stated plainly so the gap cannot be mistaken for completeness.

| Requirement | State | Consequence |
|---|---|---|
| Rule registry with per-rule version, activation, rollback | **Absent** | Cannot retire a bad rule without a corpus rebuild |
| Per-rule clinical reviewer signature | **Absent** | No rule is clinically approved |
| Per-rule effective/expiry dates | **Absent** | Stale rules persist |
| Conflict detection between rules | **Absent** | Two rules may disagree silently |
| Coverage analysis per release | **Absent** | Coverage drift is invisible |
| Population gate for paediatric/renal | **Absent** | H-09: a child receives an adult-normal dose verdict |
| Corpus-coverage disclosure in UI | **Absent** | H-02: the user cannot see what was not checked |
| Parity gate enforced in CI | **Partial** | Parity is a point-in-time test, not a continuous gate |

**The two absences that carry direct patient risk are the population gate and the
coverage disclosure.** Everything else is a governance and maintainability gap.
Those two are clinical gaps, and they are prioritised accordingly in
`reports/global-platform/CLINICAL_GAP_REGISTER.md`.

---

## 10. Change control for the engine

Per `docs/regulatory/QUALITY_MANAGEMENT_PLAN.md` §7, any change to a rule,
threshold, severity mapping or identity-matching law is a **Class A clinical
change** and requires:

1. risk re-assessment against the affected hazards;
2. clinical review and signature;
3. a run of the frozen evaluation suite with subgroup breakdown;
4. a release approval record.

CI passing is not release approval. A green build proves the code compiles and the
existing tests still pass; it proves nothing about whether a rule change is
clinically correct.
