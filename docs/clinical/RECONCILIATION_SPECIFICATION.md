# Medication Reconciliation — Specification

**Document ID:** CLIN-008
**Version:** 1.0
**Status:** Engine `IMPLEMENTED_AND_TESTED`; clinical validation `EXTERNAL_VALIDATION_PENDING`
**Date:** 2026-12-26

> **Scope.** What the reconciliation layer does today, what it must never do, and
> the gaps between the two. Reconciliation is the function with the highest
> potential to change a patient's medication list, and therefore the one where the
> prohibition on autonomous action matters most.

---

## 1. The governing prohibition

> **The engine never changes a medication list as though a clinician approved it.**

Reconciliation produces *discrepancies*, not *corrections*. Every discrepancy is a
candidate finding awaiting human resolution. There is no code path by which
reconciliation writes an approved medication list, and adding one would violate
the product's central safety law.

This is structural, not procedural: the routes accept a review decision and record
it; they do not accept a reconciled list as input.

---

## 2. What is compared

| Source | Availability | Notes |
|---|---|---|
| Active therapy plan (existing medication list) | Implemented | The `TherapyPlan` + `Medication` rows |
| New prescription | Implemented | From `POST /api/verify` output, after confirmation |
| Patient-reported medications | Implemented | Declared contexts and text |
| Admission medication history | **Not implemented** | No admission/discharge model exists |
| Discharge medication history | **Not implemented** | Same |
| External records (EHR/FHIR) | **Adapter exists, not wired to reconciliation** | `app/fhir.py` maps resources; no reconciliation consumer |
| Pharmacy dispensing records | **Not implemented** | No dispensing integration |

**Only three of seven comparison sources exist.** Transitions-of-care
reconciliation — the highest-value use case clinically — is not implemented,
because it requires admission and discharge lists that the schema does not model.

---

## 3. Discrepancy classes

| Class | Definition | Implemented |
|---|---|---|
| Omission | In the prior list, absent from the new list, no documented reason | **Yes** |
| Duplication | Same active ingredient appearing in two entries | **Yes** |
| Strength difference | Same molecule, different strength | **Yes** |
| Formulation difference | Same molecule, different dosage form | **Yes** |
| Route difference | Same molecule, different route | **Yes** |
| Dose discrepancy | Different dose within the same strength/form | **Yes** |
| Frequency discrepancy | Different administration frequency | **Yes** |
| Unexplained change | A change with no rationale captured | **Yes** |
| Discontinuation | Present before, absent now, with an explicit stop | **Yes** |
| Uncertain identity | Either side could not be resolved | **Yes** |
| Conflicting histories | Two sources disagree on the same medicine | **Partial** — only where both sides resolve |

### 3.1 The class that must never be inferred

A **discontinuation** is distinguishable from an **omission** only if a stop is
explicitly recorded. Treating "absent from the new list" as a discontinuation would
be the engine asserting a clinical decision that nobody made. The engine reports
an omission and lets the reviewer decide whether it was intended.

---

## 4. What every discrepancy must carry

The specification requires eight fields. Current implementation status:

| Field | Required | State |
|---|---|---|
| Comparison evidence | Both sides shown side by side | **Implemented** |
| Confidence and uncertainty | Derived from identity confidence on both sides | **Implemented** |
| Clinical context | The patient contexts in force | **Partial** — contexts available, not attached per discrepancy |
| Review priority | Ranked by clinical significance | **Absent** — no priority model |
| Human review state | Pending / accepted / rejected / corrected | **Implemented** |
| Resolution reason | Free text from the reviewer | **Implemented** |
| Reviewer identity | The `Principal` who resolved it | **Implemented** — via `Principal` |
| Audit record | Append-only transition row | **Partial** — `QueueTransition` rows exist; no integrity chain |

**Review priority is the most consequential absence.** Without it, a reviewer sees
eleven discrepancies in arbitrary order and cannot tell which one matters. That is
the mechanism by which a serious omission gets resolved last — or not at all.

---

## 5. Identity uncertainty propagation

Reconciliation inherits the identity problem. If either side is unresolved, the
comparison is not merely uncertain — it may be meaningless.

| Situation | Behaviour | Why |
|---|---|---|
| Both sides resolved to the same molecule, different formulation | Formulation difference | The distinction is real and clinically relevant |
| One side unresolved | `UNCERTAIN_IDENTITY` discrepancy; no further comparison on that entry | Comparing against an unknown is not a comparison |
| Both sides unresolved | Single uncertain-identity item, not two | Avoids inflating the count |
| Resolved to different molecules with similar names | Not a discrepancy — a candidate identity error | Must route to the confirm queue, not reconciliation |

**The last row is the subtle one.** A brand-name confusion is not a medication
change; presenting it as one would invite a reviewer to "resolve" an identity error
by accepting a wrong medicine as a deliberate switch.

---

## 6. Concurrency

Two reviewers may open the same case. The engine must not let both resolve the same
discrepancy and silently keep the last write.

| Requirement | State |
|---|---|
| Optimistic concurrency control on resolution | **Partial** — transitions are append-only, so history is preserved, but last-write-wins on the current state |
| Conflict surfaced to the second reviewer | **Absent** |
| Reviewer identity on the winning decision | **Implemented** |

Append-only history means no decision is lost from the audit trail, which is the
more important half. The weaker half is that the second reviewer is not told their
input was superseded.

---

## 7. What reconciliation must never do

1. **Never auto-resolve a discrepancy**, even when the difference is trivial. The
   reviewer decides.
2. **Never treat an unresolved identity as equivalent** to a resolved one.
3. **Never infer a discontinuation** from absence.
4. **Never reorder the medication list** as a side effect of comparison.
5. **Never write to the therapy plan** on the basis of a comparison alone.
6. **Never suppress a discrepancy because a similar one was previously accepted.**
   Prior acceptance is context, not authorisation.

---

## 8. Clinical limitations

| Limitation | Consequence |
|---|---|
| No admission/discharge model | Transitions-of-care reconciliation, the highest-value case, is unavailable |
| No dispensing data | Cannot detect a dispensed-vs-prescribed mismatch |
| No external record ingestion | Cannot reconcile against another institution's list |
| No review-priority model | Reviewer must triage manually; ordering is arbitrary |
| No measured performance | No study has been run (Study C not executed) |
| No reviewer training | The people who must use it have not been trained on it |

---

## 9. Status summary

| Element | State |
|---|---|
| Discrepancy detection (9 classes) | `IMPLEMENTED_AND_TESTED` |
| Comparison evidence display | `IMPLEMENTED_AND_TESTED` |
| Human review state and resolution | `IMPLEMENTED_AND_TESTED` |
| Reviewer attribution | `IMPLEMENTED_AND_TESTED` |
| Review priority | **Absent** |
| Transitions-of-care sources | **Absent** |
| Concurrent-reviewer conflict handling | **Partial** |
| Audit integrity chain | **Partial** |
| Clinical validation | **Not performed** |
