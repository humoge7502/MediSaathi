# Clinical Risk Management File (ISO 14971 structure)

**Document ID:** CLIN-003
**Version:** 1.1
**Status:** `DOCUMENTED_ONLY` · `HUMAN_APPROVAL_REQUIRED` — every residual-risk decision requires a qualified clinical reviewer
**Date:** 2026-12-26 (updated 2026-12-30)
**Author:** founding engineering function (not a clinician)

> **This is an engineering-authored seed risk file, not an approved one.** ISO 14971
> requires that residual-risk acceptability be judged by qualified clinical
> personnel against criteria defined *before* evaluation. No clinician has seen
> this file. The hazards below are credible because they are drawn from defects
> actually found in this repository, not because a hazard-analysis workshop
> produced them.

---

## 1. Scope

Covers the safety-plane functions F-03 through F-09 and F-12 of
`docs/clinical/INTENDED_USE.md` §3 — the functions that can influence a clinical
decision. Adherence (F-10), escalation (F-11), evidence display (F-13) and
analytics (F-14) are addressed in §7 as lower-risk.

**Out of scope:** the regulatory classification question (see
`docs/regulatory/`), and any population outside the validated one (paediatric,
pregnancy, renal, hepatic — see §6).

---

## 2. Risk acceptability criteria (defined before evaluation)

| Severity of harm | Definition |
|---|---|
| **Catastrophic** | Death |
| **Critical** | Permanent impairment, or a life-threatening event requiring intervention |
| **Serious** | Temporary harm requiring treatment, or a significant delay in correct therapy |
| **Minor** | Discomfort, inconvenience, or a near-miss with no harm |
| **Negligible** | No detectable effect |

| Probability | Definition |
|---|---|
| **Frequent** | Expected to occur in normal use |
| **Probable** | Likely to occur at some point |
| **Occasional** | May occur |
| **Remote** | Unlikely but possible |
| **Improbable** | Only conceivable under unusual circumstances |

### 2.1 Acceptance matrix

| | Negligible | Minor | Serious | Critical | Catastrophic |
|---|---|---|---|---|---|
| **Frequent** | Accept | Accept | **Reduce** | **Unacceptable** | **Unacceptable** |
| **Probable** | Accept | Accept | **Reduce** | **Unacceptable** | **Unacceptable** |
| **Occasional** | Accept | Accept | Reduce | **Reduce** | **Unacceptable** |
| **Remote** | Accept | Accept | Accept | Reduce | **Reduce** |
| **Improbable** | Accept | Accept | Accept | Accept | Reduce |

**Reduce** = acceptable only with a documented control *and* disclosed
information for safety *and* clinical sign-off.
**Unacceptable** = must be designed out; no residual-risk acceptance possible.

---

## 3. Hazard analysis

Each hazard records: cause, hazardous situation, harm, pre-control risk, control,
post-control risk, and the **evidence that the control actually works** — which
for this repository means a named test, not a claim.

### H-01 — Wrong medicine identity accepted

| Field | Value |
|---|---|
| Function | F-03 (identity resolution), F-09 (review) |
| Cause | Formulation/ingredient confusion; brand ambiguity; OCR misread; strength conflated with ingredient |
| Hazardous situation | A medicine is recorded as X when the prescription said Y |
| Harm | The safety plane screens the wrong drug; a real interaction is not reported |
| Pre-control severity / probability | Critical / Occasional |
| Pre-control acceptability | **Reduce** |
| Controls | (1) Ingredient, salt, formulation, strength and route are separate fields and are never merged — the identity model forbids the conflation. (2) Confidence gate routes ambiguous cases to the confirm queue. (3) Identity is never auto-confirmed below threshold. (4) Reviewer sees every surviving candidate, not just the best. |
| Post-control severity / probability | Critical / Remote |
| Post-control acceptability | **Reduce** — requires clinical sign-off and the H-01 disclosure |
| **Evidence** | `tests/molecule-identity.test.ts`, `test_molecule_identity.py`, `test_pmbjp_identity.py`, confirm-queue suite |
| Remaining gap | The reviewer is not yet appointed or trained; and the UI does not yet show which rules key on the chosen molecule (§5.1 of governance) |

### H-02 — Interaction missed because a medicine is unresolvable

| Field | Value |
|---|---|
| Function | F-04 |
| Cause | Molecule absent from the corpus; brand not mapped; combination product unparsed |
| Hazardous situation | A prescriber sees no interaction warning and infers the combination is safe |
| Harm | A clinically significant interaction is dispensed |
| Pre-control severity / probability | **Catastrophic / Occasional** |
| Pre-control acceptability | **Unacceptable** |
| Controls | (1) Unresolvable identity produces an **explicit `UNKNOWN` state**, never silence. (2) Coverage is measurable and reported — the corpus holds 625 molecules (625 as written, 583 after splitting combination rows) against an Indian market far larger. (3) The UI must state that the corpus is not exhaustive. |
| Post-control severity / probability | Catastrophic / Remote |
| Post-control acceptability | **Reduce** — the residual risk is real and can only be mitigated by disclosure, not eliminated |
| **Evidence** | `test_safety.py`, `test_safety_v2.py`, `tests/dataset-tables.test.ts` |
| Remaining gap | **The UI disclosure that the corpus is finite does not exist.** This is the most important open control. |

### H-03 — Contraindication missed because context is not declared

| Field | Value |
|---|---|
| Function | F-05 |
| Cause | Patient context absent, misspelled, or expressed in a synonym not in the alias law |
| Hazardous situation | A contraindicated medicine is presented as unremarkable |
| Harm | Contraindicated drug dispensed |
| Pre-control severity / probability | Critical / Probable |
| Controls | (1) A clinical alias law maps declared context synonyms to canonical condition codes. (2) Missing context produces a **visible gap**, never a negative finding. (3) Two condition codes historically carried two spellings each and are bridged explicitly. |
| Post-control severity / probability | Critical / Occasional |
| Post-control acceptability | **Reduce** |
| **Evidence** | `test_context_aliases.py`, `tests/context-aliases.test.ts` |
| Remaining gap | Alias coverage is finite; an unrecognised synonym still yields a gap, not a match. The gap must be loud. |

### H-04 — Severity understated

| Field | Value |
|---|---|
| Function | F-04, F-05 |
| Cause | Source severity mapping error; a rule demoted without clinical authority |
| Hazardous situation | A major interaction is displayed with minor styling |
| Harm | Alert dismissed; interaction occurs |
| Pre-control severity / probability | Critical / Occasional |
| Controls | (1) A severity law maps source terms to the pipeline enum and is tested. (2) Severity cannot be downgraded by the model — the model reads, it does not decide. (3) Severity banding is visually distinct; not every finding is red. |
| Post-control severity / probability | Critical / Remote |
| Post-control acceptability | Reduce |
| **Evidence** | `test_severity_law.py`, `tests/gate.test.ts` |

### H-05 — Safety finding silently suppressed

| Field | Value |
|---|---|
| Function | F-04…F-07 |
| Cause | Exception inside the safety plane; a caught error treated as "no findings" |
| Hazardous situation | The user believes screening ran and found nothing, when it failed |
| Harm | All of H-02/H-03/H-04 outcomes, undetected |
| Pre-control severity / probability | **Catastrophic / Occasional** |
| Pre-control acceptability | **Unacceptable** |
| Controls | (1) The plane is deterministic and zero-network: no I/O in the decision path, so fewer failure modes. (2) Failure refuses rather than degrading — a refusal is a designed success state. (3) The red-team suite exercises adversarial inputs. |
| Post-control severity / probability | Catastrophic / Improbable |
| Post-control acceptability | **Accept** at improbable with the refusal control |
| **Evidence** | `test_redteam.py` (43 cases), `tests/breaker.test.ts`, refusal tests |
| Note | This is the control the architecture exists to provide. It is the strongest hazard control in the product. |

### H-06 — Cross-tenant data exposure

| Field | Value |
|---|---|
| Function | All patient-data functions |
| Cause | Query without an organisation predicate |
| Hazardous situation | One clinic sees another clinic's patient |
| Harm | Privacy breach; possibly wrong patient's medication list acted upon |
| Pre-control severity / probability | Critical / Probable |
| Controls | (1) `scopeFor()` takes a **required** `Principal`; the arity break is the safety property. (2) A patient row always names an organisation. (3) Cross-tenant isolation tests. |
| Post-control severity / probability | Critical / Remote |
| Post-control acceptability | Reduce |
| **Evidence** | `tests/tenancy.test.ts` (405 lines), `tests/ownership.test.ts` |

### H-07 — Unauthenticated access to patient data

| Field | Value |
|---|---|
| Function | All |
| Cause | Credential substrate present but never enforced |
| Hazardous situation | Any caller reads any patient record |
| Harm | Full disclosure; tampering with a medication list |
| Pre-control severity / probability | **Catastrophic / Frequent** |
| Pre-control acceptability | **Unacceptable** |
| Controls | (1) `guard()` fail-closed on every patient-data route. (2) Default-deny: authentication required unless `MEDISAATHI_AUTH_DEV_OPEN=1` is explicitly set. (3) Exact-match public allowlist so a new subroute cannot inherit a bypass. (4) Fail-closed on database error. |
| Post-control severity / probability | Catastrophic / Improbable |
| Post-control acceptability | **Accept** |
| **Evidence** | `tests/tenancy.test.ts`, `tests/proxy.security.test.ts`, 550 web + 518 API tests green, `tsc --noEmit` exit 0 |
| Note | **This control landed during this work programme and is the single largest risk reduction achieved.** |

### H-08 — Copilot fabricates a clinical fact

| Field | Value |
|---|---|
| Function | F-12 |
| Cause | Ungrounded generation; retrieval returning an irrelevant chunk; prompt injection from document content |
| Hazardous situation | A confident, cited-looking answer that has no basis in the corpus |
| Harm | Clinician acts on fabricated evidence |
| Pre-control severity / probability | Critical / Probable |
| Controls | (1) Answers restricted to retrieved knowledge chunks. (2) Citation verification. (3) Retrieval-quality threshold with refusal below it. (4) Scope refusal for out-of-scope questions. (5) Prompt-injection tests. (6) Model output validation. |
| Post-control severity / probability | Critical / Occasional |
| Post-control acceptability | **Reduce** — generative output cannot be made zero-risk |
| **Evidence** | `tests/copilot.test.ts`, `test_redteam.py`, `tests/nlg-coverage.test.ts` |
| Remaining gap | The emergency-escalation wording has not been clinically reviewed. |

### H-09 — Paediatric or renally-impaired patient treated as adult-normal

| Field | Value |
|---|---|
| Function | F-07 (dose limits), F-03 |
| Cause | No weight input; no renal-function model sufficient for dosing; age was stored but not applied to the safety route before 2026-12-30 |
| Hazardous situation | A child's prescription is screened against adult daily maxima and returns "within limits" |
| Harm | Dose error; the most likely route to real harm in actual use |
| Pre-control severity / probability | **Critical / Probable** |
| Pre-control acceptability | **Unacceptable** |
| Controls | (1) Intended use excludes these populations (document). (2) The system must refuse to present a dose verdict for a patient outside the validated population. **(3) IMPLEMENTED 2026-12-27 in BOTH tiers:** API `apps/api/app/safety/population.py` + gate in `assemble()` (`6acaed9`); web `apps/web/src/lib/safety/population.ts` + gate at the top of `runSafetyPlane()` (`b105d74`). The two boundaries are asserted equal by a test. **(4) IMPLEMENTED 2026-12-30 (web product):** `src/lib/patient-contexts.ts` merges the selected patient's stored contexts and age-derived `age_under_*` band with additive visit declarations; `/api/verify` applies and persists them; `/api/plans` re-screens legacy pass records and returns 409 on a refused screen; `applyRegimenEscalation` suppresses a definitive regimen sub-verdict on a refused base report. **(5) IMPLEMENTED 2026-12-30:** both `screen_regimen` and `screenRegimen` apply the existing population gate before any field or finding rule and return a blocking `refused` result with explicit provenance; `ml/regimen.py` passes declared contexts through the same gate for its single-prescription arm. |
| Post-control severity / probability | Critical / Occasional — the control exists on both tiers, but the boundary and wording are the engineer's over-inclusive default, not a clinical decision |
| Post-control acceptability | **Reduce** — reduced, not accepted; the control is unapproved and untested on real patients |
| **Evidence** | API: `apps/api/tests/test_population_gate.py` (34 tests). Web: `apps/web/tests/population-gate.test.ts` (23 tests). Both include a refusal for every paediatric band, pregnancy, lactation and renal/hepatic context, an adult-prescription **control** (without it a gate refusing everything would pass), a confirm/rescreen survival test (RES-1's failure mode), and a plan-blocked assertion. A cross-tier test asserts the TS and Python boundary sets are equal. The parity corpus was re-sealed v12→v13 for the 13 cases whose declared context is gated (`pre_gate_expect` keeps the old label); both engines agree 164/164 at v13. **2026-12-30:** web route suite `apps/web/tests/verify-patient-context.test.ts` (8 tests / 45 assertions) covers stored age/context, legacy-pass plan block and regimen suppression; affected route suites 100/100. **Regimen gate:** `apps/api/tests/test_regimen.py` and `apps/web/tests/regimen-combination.test.ts` cover every population code on clean and would-be-contraindication reads, and both Python evaluation arms carry contexts through the gate; combination-contraindication coverage is preserved with non-gated `long_qt_history`. |
| Remaining gap | **The boundary is not clinically approved** (HRD-10) and the wording has not been reviewed. The gate is deliberately over-inclusive: a false refusal costs a pharmacist a review, a false pass costs a patient a dose error. Undeclared/missing age or context is still not gated — absence of a declaration is not evidence of an adult or of any excluded population. The stored-profile bypass and regimen-screen gap are fixed, but broader missing-information controls (coverage honesty, missing frequency/strength, unknown-brand containment, contradictory-token detection) remain open in `docs/CLINICAL_SAFETY_DECISION_BRIEF.md`. |
| Required action | (a) Clinical lead to confirm or narrow `POPULATION_GATE_CODES` and approve the refusal wording (HRD-10). (b) Non-inventing medical history inputs remain the product's responsibility. |

### H-10 — Alert fatigue causes a real alert to be dismissed

| Field | Value |
|---|---|
| Function | F-04…F-07, review UI |
| Cause | Uniform visual urgency; excessive low-value findings; duplicate findings on one screen |
| Hazardous situation | A critical finding is dismissed along with routine ones |
| Harm | Interaction or contraindication missed |
| Pre-control severity / probability | Serious / Probable |
| Controls | (1) Severity is clinically governed and banded. (2) Not all warnings are red — explicitly required by the design principles. (3) Findings carry evidence so the reviewer can triage. |
| Post-control severity / probability | Serious / Occasional |
| Post-control acceptability | Reduce |
| **Evidence** | `tests/theme.test.ts` (contrast and severity paint), severity law tests |
| Remaining gap | No measured study of dismissal rate; no usability evaluation has been run. |

---

## 4. Risk control summary

| Control type | Count | Which |
|---|---|---|
| Inherent safety by design | 6 | Separate identity fields; no I/O in decision path; refusal as success; required principal argument; default-deny auth; deterministic plane |
| Protective measures in software | 8 | Confidence gate; confirm queue; `UNKNOWN` state; alias law; severity law; citation verification; scope refusal; exact-match allowlist |
| Information for safety | 3 | Intended-use limits; finite-corpus disclosure (planned); population limits (**implemented 2026-12-27 as a software refusal gate in both tiers**, boundary pending clinical approval) |

**Information for safety is the weakest category: the finite-corpus disclosure
(H-02) is still planned, not implemented.** H-09 was moved out of a disclosure
into an implemented fail-closed refusal gate on 2026-12-27 (both tiers), but
its boundary is the engineering default, not an approved clinical limit
(HRD-10). ISO 14971 treats information for safety as the least effective
control; relying on a disclosure that does not exist for H-02 remains a genuine
gap, not a documentation formality.

---

## 5. Residual risk evaluation

| Hazard | Residual | Acceptable? | Signed by |
|---|---|---|---|
| H-01 | Critical/Remote | Reduce — needs sign-off | **Not signed** |
| H-02 | Catastrophic/Remote | Reduce — needs sign-off | **Not signed** |
| H-03 | Critical/Occasional | Reduce — needs sign-off | **Not signed** |
| H-04 | Critical/Remote | Reduce — needs sign-off | **Not signed** |
| H-05 | Catastrophic/Improbable | Accept | **Not signed** |
| H-06 | Critical/Remote | Reduce | **Not signed** |
| H-07 | Catastrophic/Improbable | Accept | **Not signed** |
| H-08 | Critical/Occasional | Reduce | **Not signed** |
| H-09 | Critical/Occasional | **Reduce — control IMPLEMENTED in both tiers 2026-12-27** (`population.py` / `population.ts`, refuses before any finding); regimen-screen gate added 2026-12-30; boundary + wording unapproved (**HRD-10**) | **Not signed** |
| H-10 | Serious/Occasional | Reduce | **Not signed** |

**No residual risk has been accepted by a qualified person.** Under ISO 14971 the
file is incomplete until that signature exists; this document is an input to that
review, not a substitute for it.

---

## 6. Overall residual risk and benefit assessment

Not performed. A benefit–risk assessment requires knowing the clinical benefit,
which requires clinical evidence, which does not exist (see
`docs/clinical/VALIDATION_MASTER_PLAN.md`). Any statement that the benefits
outweigh the risks would be unsupported.

---

## 7. Lower-risk functions

| Function | Hazards considered | Residual |
|---|---|---|
| F-10 Adherence | Wrong reminder time; missed catch-up window | Minor/Occasional — informational only, no dose computed |
| F-11 Escalation | Notification to the wrong caregiver | Serious/Remote — join-code scoping and non-disclosure of codes |
| F-13 Evidence display | Misleading claim about engine performance | Minor — self-test results are labelled as internal |
| F-14 Analytics | Aggregate revealing an individual | Minor/Remote — aggregated counters, no patient identity |

---

## 8. Change log

| Date | Change |
|---|---|
| 2026-12-26 | Initial seed file. H-01…H-10 from defects found in this repository. H-07 marked as the largest risk reduction achieved; H-09 marked as the weakest control. |
| 2026-12-30 | H-09 web addendum: `/api/verify` and `/api/plans` apply stored patient contexts and age-derived paediatric gate bands; legacy `pass` records are re-screened at plan start and refused-base regimen sub-verdicts are suppressed. New 8-test / 45-assertion route suite. Boundary/wording remain unapproved (HRD-10); missing/undeclared and other input-completeness gaps remain open in `CLINICAL_SAFETY_DECISION_BRIEF.md`. |
