# Clinical Validation Master Plan

**Document ID:** CLIN-005
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — no study has been run, no ethics approval exists, no dataset has been independently annotated
**Date:** 2026-12-26
**Author:** founding engineering function

> **Nothing in this document has been executed.** It designs four studies, specifies
> their endpoints and statistics, and states what evidence each would produce. It
> is a plan a clinical research organisation could execute, not a report of
> results. The repository's existing tests are *internal consistency* evidence and
> are not clinical validation; conflating the two would be the single most
> damaging misrepresentation available to this project.

---

## 1. Why this plan exists and what it is not

A benchmark that shows the engine agrees with its own fixtures proves the engine
is self-consistent. It does not show that the engine agrees with clinical
reality, because the fixtures were written by the same people who wrote the
rules, against the same corpus the rules read.

**The validation question is different:** given a prescription a real clinician
wrote, does MediSaathi reach the conclusion an independent qualified professional
reaches, and does it refuse when it cannot?

Every study below is designed to answer that question with a reference standard
that is independent of the corpus.

### 1.1 The three things that must be independent

| Element | Must be independent of | Why |
|---|---|---|
| Annotation | The corpus the engine reads | Otherwise the engine is graded on its own training data |
| Annotators | Each other, and the engineering team | Otherwise agreement measures shared assumptions |
| Test set | Any data used to tune thresholds | Otherwise the result measures memorisation |

None of the three holds today for any dataset in this repository.

---

## 2. Study A — Medication identity

### 2.1 Objective

Measure whether the identity pipeline correctly resolves brand, ingredient,
strength, formulation, route and combination structure, **and** whether it
correctly identifies when it cannot.

### 2.2 Design

Retrospective, blinded, cross-sectional. Prescription lines are presented to the
system and to two independent annotators; the system's output is compared to the
adjudicated reference.

### 2.3 Endpoints

| ID | Endpoint | Metric | Target |
|---|---|---|---|
| A-P1 | Ingredient identification | Exact-match accuracy vs adjudicated reference | To be set by clinical lead |
| A-P2 | Brand identification | Exact-match accuracy | To be set |
| A-P3 | Strength identification | Exact-match accuracy | To be set |
| A-P4 | Formulation identification | Exact-match accuracy | To be set |
| A-P5 | Route identification | Exact-match accuracy | To be set |
| A-P6 | Combination-product structure | Correct decomposition rate | To be set |
| A-P7 | **Uncertainty detection** | Sensitivity of the "I cannot resolve this" signal | **Target: high recall — a missed uncertainty is a false confirmation** |
| A-P8 | **Refusal performance** | Specificity of refusal (does not refuse the resolvable) | Balanced against A-P7 |
| A-P9 | Calibration | Reliability diagram; expected calibration error | Reported, not gated |

**Targets are deliberately left blank.** Setting an accuracy target before the
reference standard exists invites picking a target the current engine already
meets. The clinical lead sets them after seeing the reference distribution.

### 2.4 The endpoint that matters most

**A-P7 is the load-bearing endpoint.** A system that resolves 95% correctly and
never says "I don't know" is more dangerous than one that resolves 85% and flags
the rest, because the first hides its errors inside a confirm queue that looks
routine. The design weights A-P7 accordingly.

### 2.5 Data requirements

- 500+ prescription lines from a licensed source, or synthetic lines explicitly
  labelled as synthetic and *not* used for any efficacy claim.
- Two independent annotators per line, blinded to each other and to the engine.
- A third adjudicator for disagreements.
- A dataset licence permitting this use (see
  `docs/data/DATA_LICENSING_REGISTER.md`).

### 2.6 What this study cannot show

It cannot show clinical benefit. Correct identity is a precondition for safety
screening, not evidence that screening helps patients.

---

## 3. Study B — Safety screening

### 3.1 Objective

Measure detection of interactions, contraindications, dose-limit breaches and
duplicates, and — critically — measure **false negatives** and **refusals**.

### 3.2 Design

Retrospective case–control. Construct medication lists with known clinically
significant findings (cases) and matched lists without them (controls). Blinded
presentation to the engine.

### 3.3 Endpoints

| ID | Endpoint | Metric | Note |
|---|---|---|---|
| B-P1 | Interaction detection | Sensitivity vs adjudicated reference | The primary safety endpoint |
| B-P2 | Interaction false positives | 1 − specificity | Reported per severity band |
| B-P3 | Contraindication detection | Sensitivity | |
| B-P4 | Dose-limit detection | Sensitivity | |
| B-P5 | Duplicate detection | Sensitivity | |
| B-P6 | **Unsupported-case refusal** | Rate of correct refusal when identity or context is insufficient | A silent pass is a failure |
| B-P7 | Severity agreement | Agreement on severity band, weighted | An understated severity is a false negative in disguise |
| B-P8 | Coverage by medicine class | Proportion of test medicines present in corpus | Exposes corpus gaps as a first-class result |

### 3.4 Stratification

Results must be reported stratified by: severity band, medicine class, corpus
presence (in-corpus vs out-of-corpus), and single vs combination product.

**Why stratification is mandatory.** An aggregate sensitivity of 0.90 can conceal
0.99 on common pairs and 0.40 on a class where the corpus is thin. The aggregate
is the number that gets quoted in marketing; the stratum is the number that
determines whether a patient is harmed.

### 3.5 The metric that must be reported even when unflattering

**B-P2 (false positives) must be published alongside B-P1.** A safety checker
that flags everything achieves perfect sensitivity and is clinically useless
through alarm fatigue (H-10). Reporting sensitivity alone is a form of
misrepresentation even when every number is true.

### 3.6 What this study cannot show

It cannot show that the engine reduces harm. That requires Study D.

---

## 4. Study C — Medication reconciliation

### 4.1 Objective

Measure whether the reconciliation engine identifies clinically relevant
discrepancies between two medication lists, and whether reviewers agree with it.

### 4.2 Endpoints

| ID | Endpoint | Metric |
|---|---|---|
| C-P1 | Discrepancy detection | Sensitivity vs adjudicated reference |
| C-P2 | Clinically relevant discrepancy resolution | Proportion correctly characterised |
| C-P3 | Inter-rater agreement with reviewers | Cohen's κ or Gwet's AC1 |
| C-P4 | Time to review | Median and IQR per case |
| C-P5 | Uncertainty handling | Rate of correctly flagged uncertain identities |

### 4.3 Design note

Reconciliation has no ground truth independent of a clinician's judgement — two
lists either differ or they do not, but whether the difference *matters* is a
clinical judgement. The reference standard is therefore an adjudicated panel, and
the study measures agreement with that panel rather than accuracy against a fact.

---

## 5. Study D — Prospective evaluation

### 5.1 Objective

Measure whether deploying MediSaathi in a real workflow changes clinically
meaningful outcomes or process measures, without causing harm.

### 5.2 Design

Prospective, controlled. Either a stepped-wedge cluster design across wards or a
before–after design with a concurrent control, depending on site feasibility.

### 5.3 Endpoints

| ID | Endpoint | Type | Note |
|---|---|---|---|
| D-P1 | Rate of clinically significant medication discrepancies detected per admission | Process | Primary process endpoint |
| D-P2 | Time from prescription to pharmacist review | Process | Workflow value |
| D-P3 | Rate of intercepted potentially harmful orders | Process | The outcome the product claims |
| D-P4 | **Adverse events attributable to the system** | Safety | Including missed findings and false reassurance |
| D-P5 | Alert override rate by severity | Safety/human factors | A high override rate on severe alerts is a design failure signal |
| D-P6 | User-reported trust calibration | Qualitative | Do users know when to distrust it |

### 5.4 Sample size

**Not calculable until D-P1's baseline rate is known at the site.** Any number
stated now would be invented. The plan specifies that the sample-size rationale
must be written *before* enrolment and must state the assumed baseline rate, the
minimum detectable effect, power and alpha.

### 5.5 Ethics and governance prerequisites

| Requirement | State |
|---|---|
| Ethics committee / IRB approval | **None sought** |
| Institutional sign-off | **None** |
| Data protection impact assessment | **Not performed** |
| Consent strategy (patient and clinician) | **Not designed** |
| Safety monitoring board | **Not constituted** |
| Adverse event reporting route | **Not established** |
| Insurance | **Not arranged** |

**No study may begin until every row above is satisfied.** This is not a
formality: a prospective study with identifiable records and no ethics approval is
a research misconduct exposure independent of any clinical risk.

---

## 6. Evaluation infrastructure

### 6.1 What exists

| Component | State |
|---|---|
| Frozen evaluation suites | **Exists** — `eval/regression_gate.py`, `eval/results/E-A..E-H` |
| Parity harness (Python ↔ TypeScript) | **Exists** — `eval/parity/`, `tools/parity_v*.py` |
| Dataset versioning | **Partial** — `data/manifest.json` hash-pins 22 files |
| Annotation versioning | **Absent** |
| Independent annotators | **Absent** |
| Blind evaluation | **Absent** |
| Train/test separation | **Not formalised** — no model training occurs in the decision path, so the risk is confined to threshold tuning |
| Confidence intervals on reported metrics | **Absent** from the current result files |
| Calibration curves | **Absent** |
| Subgroup analysis | **Absent** |
| Release-to-release comparison | **Partial** — results are stored per run |

### 6.2 The statistical requirements any reported number must meet

A metric reported without all of the following is not a clinical result:

1. **n** and the composition of the sample.
2. **Confidence interval** (Wilson for proportions, bootstrap for paired).
3. **The corpus version** in force.
4. **The engine version** (commit SHA).
5. **The reference standard** used and how it was adjudicated.
6. **The stratification** required by §3.4.

The repository's current result files record some of these and not others. Before
any number reaches an investor deck or a customer, all six must be present.

---

## 7. What the existing test suite does and does not prove

This distinction must survive contact with a commercial team under pressure.

| Evidence | Proves | Does **not** prove |
|---|---|---|
| 518 API tests passing | The code behaves as specified against its own fixtures | That the specification is clinically correct |
| 550 web tests passing | The two tiers behave consistently | That either tier is right |
| Parity harness agreement | The implementations agree | That the agreed answer is clinically valid |
| Frozen evaluation suites | No regression against a fixed set | External validity of that set |
| Severity law tests | Severity mapping is deterministic | That the severities are the correct ones |
| Red-team suite | Adversarial inputs do not break the plane | That benign real inputs are handled correctly |

**Every row above is `INTERNAL TEST EVIDENCE`.** None is clinical validation. The
repository contains no clinical validation, and the evidence register records this
per claim.

---

## 8. Sequence and dependencies

| Step | Depends on | Blocker |
|---|---|---|
| 1. Appoint clinical lead and pharmacist | Founder decision | **Human action** |
| 2. Resolve the data-licence blocker | Commercial/legal decision | **Human action** — CC BY-NC-SA forbids commercial use |
| 3. Obtain a licensed, independently annotatable dataset | Step 2 | External |
| 4. Study A (identity) | Steps 1–3 | — |
| 5. Study B (screening) | Step 4 | — |
| 6. Study C (reconciliation) | Step 5 | — |
| 7. Study D (prospective) | Steps 1–6 + ethics approval | Institutional |

**Steps 1 and 2 gate everything.** No amount of engineering shortens them,
because one requires a qualified person and the other requires a decision the
engineering function is not authorised to make.

---

## 9. Honest status

| Question | Answer |
|---|---|
| Has any study been run? | **No** |
| Does any ethics approval exist? | **No** |
| Does any independently annotated dataset exist? | **No** |
| Is there any clinical evidence of effectiveness? | **No** |
| Is there internal test evidence? | **Yes** — 1,068 tests across two tiers |
| Can the platform be described as clinically validated? | **No** |
| Can it be described as safe and effective? | **No** — that is a regulatory determination requiring this evidence |
