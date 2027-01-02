# MediSaathi — Clinical Gap Register

**Report ID:** AUDIT-004
**Audit date:** 2026-12-24
**Base commit:** `6a56decda0a43b364cac050a4076baccbc6aed90`
**Scope:** `apps/api/app/safety/*`, `apps/web/src/lib/safety/*`, `apps/web/src/lib/ai/*`, `apps/api/app/{gate,queue,consent,fhir,nlg,vision}.py`, `data/`
**Overall clinical posture:** **NOT VALIDATED FOR CLINICAL USE.** No rule, threshold or finding in this repository has been reviewed by any clinician. Everything below is engineering-verified and clinically unreviewed.

---

## 0. Standing constraint

This register was produced under the mission's clinical safety prohibitions, which remain in force and are not negotiable by any later phase:

> No autonomous prescribing. No autonomous medication discontinuation. No autonomous dosage modification. No automatic clinical treatment recommendation without an authorised, validated workflow. No AI override of deterministic safety rules. No silent suppression of a safety finding. No automatic confirmation of ambiguous medication identity. No conversion of missing data into a negative clinical finding. No unsupported extrapolation of medication safety rules. No clinical deployment with real patient data before all required security, privacy, clinical, institutional and regulatory approvals are established.

Every remediation below is designed to move the system *toward* those constraints. None relaxes them.

---

## 1. What the safety plane actually does — measured

An earlier framing of this product as "a big safety engine" overstates its surface. The measured runtime surface is **four rule families over five reference tables.** That is not a criticism; a small, correct, deterministic rule set is worth more than a large unverified one. But the scope must be stated accurately, because the commercial and clinical narrative will otherwise outrun the code.

### 1.1 Tables loaded at runtime

| Table | Loaded by | Lines |
|---|---|---|
| `data/brands.csv` | API `engine.py:131`, web compiled dataset | brand → molecule resolution |
| `data/interactions.csv` | API `engine.py:144`, web compiled dataset | molecule-pair interactions |
| `data/contraindications.csv` | API `engine.py:149`, web compiled dataset | context → molecule contraindications |
| `data/reference/dose_caps.csv` | `dosing.py:65`, web `dose-caps.generated.ts` | per-molecule daily caps + `basis` |
| `data/reference/qt_prolonging.csv` | both tiers | QT-prolonging classification |

### 1.2 Tables present but **not** consulted by any runtime path

| Table | Size | Runtime consumers | Build consumers | Status |
|---|---|---|---|---|
| `faers_pvpi_signals.csv` | 44.4 KB — 148 banded signal pointers + PvPI mapping | **0** | **0** | Orphaned |
| `adherence_studies.json` | 4.4 KB — 8 structured studies | **0** | **0** | Orphaned |
| `salad_confusables.csv` | 53.7 KB | 0 | 1 (`tools/`) | Build-time only |
| `molecule_aliases.csv` | 2.7 KB | 0 | 2 | Build-time only |
| `molecule_merges.csv` | 14.4 KB | 0 | 1 | Build-time only |
| `rxnorm_molecule_map.csv` | 61.8 KB | 0 | 1 | Build-time only |
| `pmbjp_molecule_repairs.csv` | 33.2 KB | 0 | 1 | Build-time only |

**Finding C-01 — orphaned reference data (`CLN-001`).** `faers_pvpi_signals.csv` (148 signal pointers mapped to India's PvPI) and `adherence_studies.json` are hash-pinned in `data/manifest.json` and therefore asserted as reviewed content, but nothing reads them. This matters three ways:

1. **Diligence risk.** A reviewer sees a pharmacovigilance signal table and reasonably assumes the product surfaces signals. It does not.
2. **Manifest integrity.** The manifest claims the bytes are the reviewed bytes. True — but reviewed for a purpose nothing implements.
3. **Safety-positive opportunity foregone.** A signal table is exactly the kind of thing that *should* be surfaced as an advisory, never as a verdict. Leaving it inert is safe but leaves value on the floor.

**Severity:** MEDIUM (clinical capability), HIGH (diligence accuracy)
**Proposed remediation:** Phase 1. Either wire it or mark it. Preferred: add a `signal` finding type that surfaces PvPI/FAERS signals as **advisory-only, never verdict-bearing**, with an explicit `basis` and source pointer, plus a test asserting a signal can never change a verdict. Alternatively, move the two files to an `unwired/` directory excluded from the manifest so the manifest only asserts on consumed content. Record whichever is chosen in `DATA_AND_LICENCE_AUDIT.md`.
**Acceptance criteria:** No hash-pinned reference table has zero consumers, enforced by a test. A signal finding is provably incapable of altering a verdict.
**Human approval required:** Yes — any new clinical signal path needs clinical sign-off before it is relied upon.

### 1.3 Rule families

| Family | Behaviour | Evidence |
|---|---|---|
| **Interaction** | Molecule-pair interaction with severity | `engine.py`, `interactions.csv` |
| **Contraindication** | Context flag (e.g. `age_under_12`, pregnancy) × molecule | `engine.py`, `contraindications.csv`, `CONTEXTS` vocabulary includes `qt_prolongation_history` |
| **Dose cap** | Aggregate daily mg per molecule against cap, with `basis` | `dosing.py:65-91` |
| **QT prolongation** | Classification + interaction with QT-prolonging history | `qt_prolonging.csv`, `engine.py:91` |
| **Regimen escalation** | Longitudinal composition of the above across the active regimen | `safety/regimen.py` (both tiers), `applyRegimenEscalation` |

### 1.4 What is **not** modelled — and must be said plainly

| Domain | State | Consequence |
|---|---|---|
| Renal dosing / eGFR / dialysis | **Absent.** No `renal`, `creatinine`, `eGFR`, `dialysis` in any runtime safety path. | A renally-impaired patient receives standard full-dose caps. |
| Hepatic dosing / Child-Pugh | **Absent.** | As above for hepatic impairment. |
| Weight- or BSA-based paediatric dosing | **Absent.** Paediatrics is a single `age_under_12` boolean-ish context. | No mg/kg dosing. |
| Age-band dosing (elderly) | Absent | No Beers/STOPP criteria |
| Allometry / obesity | Absent | — |
| Pharmacogenomics | Absent | — |
| Duplicate-therapy detection across brand aliases | Partial — alias/merge tables are build-time | Depends entirely on build-time resolution correctness |
| Max-duration / course limits | Not separately modelled | — |
| Lab monitoring requirements | Absent | No "check INR in 5 days" output |
| Pregnancy trimester specificity | Single pregnancy flag, not trimester-differentiated | Trimester-specific risk not expressible |
| Lactation | Flag only if present in `CONTEXTS` | — |
| Allergen / cross-reactivity | Not modelled as a rule family | — |

**Finding C-02 — organ-function dosing is entirely absent (`CLN-002`).** This is the single largest clinical capability gap. A medication-safety product that caps a dose without knowing renal function will advise a full dose to a dialysis patient. The cap is *deterministic and correct given its inputs*; the inputs are incomplete, and the design does not currently record that incompleteness as a safety-relevant unknown.

**Severity:** HIGH for clinical use; NOT_APPLICABLE for the demo (no organ-function data is ingested)
**Critical design requirement:** This must **not** be fixed by defaulting to a normal renal function. Per the standing constraint *"No conversion of missing data into a negative clinical finding,"* absence of renal function data must be represented as *unknown*, and any dose verdict rendered while it is unknown must carry an explicit "renal function not assessed" caveat that a clinician cannot miss. That is a representation problem before it is a rule problem.
**Proposed remediation:** Phase 5. Add a `ClinicalContext` model carrying renal/hepatic/weight/gestational-age inputs, each explicitly tri-state (`present`, `absent`, `unknown`). Rule families declare which inputs they require. A verdict computed without a required input is labelled `incomplete_input` and never `pass`. Then add the rule families in priority order: renal, hepatic, weight-based paediatric.
**Acceptance criteria:** A test proving a missing renal function cannot produce a `pass` verdict on a renally-excreted molecule. A test proving an `unknown` input is never rendered as `normal`.
**Human approval required:** Yes — every rule family requires a named clinical reviewer before use.

---

## 2. Clinical governance — the blocking gap

### 2.1 No rule provenance

**Finding C-03 (`CLN-003`).** A repository-wide search for rule provenance fields returned exactly one hit:

```
apps/api/app/safety/dosing.py: basis[mol] = (r.get("basis") or "licensed").strip()
```

That is a free-text string on a dose row, defaulting to `"licensed"` — a default that asserts a licence without evidence when the column is empty.

No rule carries: reviewer identity, review date, approval state, effective-from date, expiry date, supersession link, change rationale, or per-source licence. Thresholds are versioned as a *set* (`DEFAULT_THRESHOLD_SET_ID`, "law v12"), which is good engineering, but a version identifier is not a governance record.

**Severity:** HIGH — blocking for clinical use
**Clinical impact:** No rule can be signed off. No reviewer can be shown what changed between law v11 and v12. A regulator cannot be answered.
**Business impact:** A hospital pharmacy committee asks "who approved this dose cap and against what source?" The repository has no field for the answer. This is the single most likely reason a pilot stalls in procurement.
**Proposed remediation:** Phase 1, as a **schema decision, not a documentation task** — adding provenance now is a column; adding it after the corpus grows is a migration.
1. Add a `rule_provenance` record per rule (or per rule row) with: `rule_id`, `version`, `source_authority`, `source_citation`, `source_licence`, `reviewer_id`, `reviewer_credential`, `reviewed_at`, `approved_at`, `effective_from`, `expires_at`, `supersedes`, `change_rationale`, `state` (`draft`/`in_review`/`approved`/`superseded`/`expired`).
2. Fail closed: a rule with `state != approved` or `expires_at < today` cannot contribute to a `pass` verdict. It renders as `rule_not_approved`, which is a *finding*, not silence.
3. Replace the `"licensed"` default with an explicit required value; an empty basis is a load-time error, not a silent assumption.
4. Surface provenance in the API response so a reviewing clinician sees the citation beside the finding.
**Dependencies:** Reviewer identity requires SEC-001 (there is no principal to attribute a review to).
**Acceptance criteria:** A test proving an unapproved or expired rule blocks a `pass`. A test proving every loaded rule row resolves to a provenance record. `make data-check` fails when a rule has no citation.

**Status 2026-12-30 — schema half implemented.** `data/rule_registry.json` gives every rule a stable id (`CR-<FAMILY>-<10 hex>`) and each family the `rule_provenance` fields (state, reviewer, credential, reviewed/approved/effective/expiry dates, supersedes, rationale); `tools/check_rule_registry.py` refuses an approved state without a named reviewer. **Not implemented:** the fail-closed runtime half (item 2), the explicit required `basis` (item 3) and provenance in the API response (item 4) — see `docs/CLINICAL_RULE_REGISTRY.md` §9. T6 still 0.
**Human approval required:** Yes — and this is the mechanism by which all later clinical approvals are recorded.

### 2.2 No reviewer identity anywhere in the confirmation loop

**Finding C-04 (`CLN-004`).** `ConfirmQueueItem` and `QueueTransition` model a **state machine**, not a **review**. They record that a transition happened; they record no actor, no credential, no rationale, no duration-on-screen.

The architecture law is *"the model reads, validated rules decide, qualified professionals review."* The third clause is the one the schema cannot express. `POST /api/queue` moves a pending item to confirmed; nothing records who did it or on what authority.

**Severity:** HIGH — blocking for clinical use
**Impact:** An unattributable clinical decision is not a clinical decision. This is also the finding that makes SEC-001 and CLN-004 a single architectural act rather than two projects.
**Proposed remediation:** Phase 2. Add `actorId`, `actorRole`, `actorCredential`, `decidedAt`, `rationale`, `timeToDecisionMs` to queue transitions. Require a rationale for any override or non-confirmation. Render the decision record in the clinician's own view so it is legible, not just storable.
**Acceptance criteria:** A confirmation without an authenticated principal is impossible at the type level. An override without a rationale is rejected.
**Human approval required:** Yes — the acceptable rationale taxonomy is a clinical decision.

---

## 3. Consent and data-subject rights

**Finding C-05 (`CLN-005`).** The API tier has a consent lifecycle the web tier does not:

```
POST /consent
GET  /consent/{consent_id}
POST /consent/{consent_id}/revoke
```

This is materially better than the web tier, which has none. `apps/api/app/consent.py` exists and is routed. Revocation is modelled, which is the hard part most implementations skip.

**Gap:** consent is recorded, but **not consulted by the decision path.** A revoked consent does not appear to block processing. There is also no web-tier equivalent, so the product surface a patient actually touches has no consent step.

**Severity:** HIGH
**Clinical impact:** None directly.
**Security/legal impact:** DPDP §6 requires consent for processing with a purpose limitation, and §13 requires withdrawal to be as easy as giving. A recorded-but-unenforced revocation is worse than no consent record, because it documents an obligation the system then ignores.
**Proposed remediation:** Phase 2. Make consent a **precondition** on the clinical routes (verify, plan, queue) in the web tier; port the API tier's consent model rather than inventing a second one; enforce revocation by blocking reads *and* writes for the affected subject while preserving the audit trail that proves the block happened.
**Acceptance criteria:** A revoked consent blocks processing and the block is itself audited. A test proves revocation is idempotent and immediate.
**Human approval required:** Yes — consent wording and the lawful-basis mapping per jurisdiction are legal determinations.

---

## 4. Adverse-event reporting

**Finding C-06 (`CLN-006`).** `POST /adr-reports` exists in the API tier. This is a genuine differentiator — a medication-safety product that can capture an adverse drug reaction in the same loop where it raised a finding is commercially and clinically distinctive, and it maps directly onto India's PvPI obligations.

**Gap:** no web-tier surface, no report export format, no submission pathway to PvPI or any authority, no recipient identity, no follow-up state machine, and no confirmation that a report was ever transmitted.

**Severity:** HIGH (for a marketed product), NOT_APPLICABLE (for the demo)
**Clinical impact:** An ADR captured and never reported is a missed signal for the whole population, which is the harm pharmacovigilance exists to prevent.
**Regulatory impact:** Once the product is used in a clinical setting, ADR reporting is a legal obligation in India (PvPI successor arrangements), the EU (EudraVigilance via a marketing-authorisation holder or the national competent authority) and the US (FAERS, with a different duty depending on whether you are the manufacturer or the user facility). **Which duty applies to MediSaathi is a legal determination and is recorded as `HUMAN_APPROVAL_REQUIRED`, not assumed here.**
**Proposed remediation:** Phase 5. (1) Web-tier capture surfaced where the finding appears. (2) A structured export (CIOMS-I style fields, or the national form's fields — chosen by jurisdiction). (3) An explicit `reported_to`, `reported_at`, `acknowledgement_ref` on the record so an unreported report is visibly unreported. (4) A never-lose-it guarantee: a captured ADR cannot be deleted by a user action.
**Acceptance criteria:** Every captured ADR is either visibly pending submission or visibly acknowledged, never silently complete.
**Human approval required:** Yes — the reporting duty and the receiving authority per market.

---

## 5. Uncertainty and refusal behaviour

This is where the repository is strongest, and the assessment should say so precisely.

### 5.1 Verified correct behaviours

| Behaviour | Evidence |
|---|---|
| Extraction failure refuses rather than guesses | `verify/route.ts`: `"Extraction crashed — refusing rather than guessing."`, returns `verdict: "refused"` |
| No medication content → refusal, not empty pass | `extraction.lines.length === 0` → `verdict: "refused"`, `confidence: 0` |
| Three-band gate: refuse `< 0.75`, human-confirm `0.75–0.90`, auto-confirm `≥ 0.90` | `safety/gate.ts`, `DEFAULT_THRESHOLD_SET_ID` |
| Gate provenance persisted per verdict | `thresholdSetId`, `prescriptionFused`, `prescriptionBand`, `gateDecisions` stored on `Prescription` |
| Degraded tier does not fake confidence | Falls back to formulary-grounded brand confidence rather than a flat guess (`RES-9`) |
| Regimen fragility modelled | `nominalVerdict` vs `worstVerdict`, `fragility`, `worlds` — read uncertainty that could hide harm escalates to queue (`TD-12`) |
| Counterfactual shows the gate is the safety | Verdict agreement 0.973 with gate → 0.072 without (A1 vs A4). **The model alone is not the product.** |

The last row is the most important number in the repository and it is a *stronger* claim than any accuracy figure: it demonstrates that value comes from the deterministic gate, not from model quality. That property survives model changes, vendor changes and model-version drift — which is exactly the resilience an enterprise buyer is paying for.

### 5.2 Uncertainty gaps

**Finding C-07 (`CLN-007`).** Missing-input representation is not systematically modelled. §1.4 records the clinical families that are absent; the deeper problem is that their absence is **silent**. A verdict computed without renal function is indistinguishable in the response from one computed with it.

Per the standing constraint, this is the prohibited pattern: *"No conversion of missing data into a negative clinical finding."* Today the system does not convert missing data into a negative finding — it simply does not know the data is missing. The distinction matters because the fix is representation, not rules.

**Severity:** HIGH
**Proposed remediation:** Phase 5. Tri-state every clinical input (`present`/`absent`/`unknown`), have each rule family declare its required inputs, and label any verdict computed with an `unknown` required input as `incomplete_input` with the missing input named in the response. Never `pass`.
**Acceptance criteria:** A test enumerating every rule family and asserting that a verdict with any required input `unknown` is not `pass` and names the input.
**Human approval required:** Yes — which inputs are *required* per rule is a clinical judgement.

---

## 6. Medication identity

**Finding C-08 (`CLN-008`).** Identity resolution is well engineered: aliases (`molecule_aliases.csv`, 2.7 KB), merges (`molecule_merges.csv`), an RxNorm molecule map (61.8 KB), PMBJP repairs (33.2 KB), and SALAD confusion pairs (53.7 KB) — all consumed at build time to produce the compiled dataset. The three-band gate ensures ambiguous identity is *queued for a human*, never auto-confirmed. That directly satisfies the constraint *"No automatic confirmation of ambiguous medication identity."*

**Gaps:**
1. Resolution is **build-time only**. A newly marketed brand cannot be resolved until someone regenerates the dataset. There is no runtime path to an external terminology service.
2. There is **no per-molecule identity confidence** surfaced to the user — only a prescription-level gate decision.
3. Indian brand coverage is the hard part of this product and the tables' provenance is recorded as synthetic-curated (`TD-5`).

**Severity:** MEDIUM
**Proposed remediation:** Phase 5. (1) A runtime resolution adapter interface (local-first, external optional) so a miss can be escalated without a rebuild. (2) Per-line identity confidence in the response. (3) A licensed terminology source; see `DATA_AND_LICENCE_AUDIT.md`.
**Acceptance criteria:** An unknown brand produces a queued identity item, never a guess, and the queue item names the candidate set that was considered.
**Human approval required:** No for the mechanism; yes before any external terminology service receives patient-adjacent data.

---

## 7. Clinical validation status

**Finding C-09 (`CLN-009`).** The repository contains a sealed benchmark with recorded figures (brand recall 1.00, frequency recall 0.9938, verdict agreement 0.973, refusal precision 1.00, n=111). These are **engineering metrics on synthetic-seeded data**, and the repository is unusually careful to say so — `TD-5` and `TD-13` record the synthetic provenance and the small fragile stratum openly.

**What this is:** evidence that the pipeline behaves as designed.
**What this is not:** clinical validation. No clinician has reviewed any output. No prospective or retrospective study exists. No real patient data has been processed.

**Severity:** Informational for engineering; `BLOCKED` for any clinical claim.
**Proposed remediation:** Phase 4 and beyond. A clinical validation protocol requires: a named principal investigator, an ethics committee approval, a pre-registered analysis plan, a defined reference standard, a sample size justification, and a statistical analysis — most of which are `EXTERNAL_DEPENDENCY` and `HUMAN_APPROVAL_REQUIRED`.
**Acceptance criteria:** Nothing in the product or its materials describes the benchmark as clinical validation.
**Human approval required:** Yes — entirely.

---

## 8. Findings index

| ID | Finding | Severity | Phase | Human approval |
|---|---|---|---|---|
| CLN-001 | Orphaned reference data (`faers_pvpi_signals.csv`, `adherence_studies.json`) hash-pinned but unread | MEDIUM / HIGH diligence | 1 | Yes (if wired) |
| CLN-002 | Organ-function dosing entirely absent; absence is silent | HIGH | 5 | Yes |
| CLN-003 | No rule provenance; `"licensed"` default asserts an unevidenced licence | HIGH — blocking | 1 | Yes |
| CLN-004 | No reviewer identity in confirmation loop | HIGH — blocking | 2 | Yes |
| CLN-005 | Consent recorded but unenforced; no web-tier consent | HIGH | 2 | Yes |
| CLN-006 | ADR capture exists; no export, submission or acknowledgement state | HIGH (marketed) | 5 | Yes |
| CLN-007 | Missing clinical inputs not represented as unknown | HIGH | 5 | Yes |
| CLN-008 | Identity resolution build-time only; no per-line confidence | MEDIUM | 5 | Partly |
| CLN-009 | Benchmark is engineering evidence, not clinical validation | Informational / `BLOCKED` | 4+ | Yes |

---

## 9. What this register does not claim

- No finding here has been reviewed by a clinician.
- No rule in the repository has been validated against a reference standard.
- Absence of a finding is not evidence of correctness; §1.4 and §2 name the families examined, and the examination was by reading and searching, not by exhaustive formal analysis.
- No regulatory classification (CDSCO, FDA, MHRA, EU MDR, HSA) is offered. Whether this is a medical device in any market is an open legal question: `HUMAN_APPROVAL_REQUIRED`.

---

**Prepared by:** automated clinical-governance audit
**Reviewed by:** none — `HUMAN_APPROVAL_REQUIRED` before any clinical reliance
**Platform status:** `BLOCKED` for clinical use until CLN-003 and CLN-004 are closed and a named clinical reviewer has signed the rule corpus.
