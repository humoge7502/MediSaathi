# CLINICAL_EXCLUSIONS — what this build must not be used for

**Document ID:** CLIN-EXCL-001
**Date:** 2026-12-27
**Canonical:** `docs/clinical/INTENDED_USE.md` §5

## Populations and uses explicitly excluded

| Exclusion | Enforced? | Evidence |
|---|---|---|
| Paediatric patients (any age band under 18) | **Yes — fail-closed refusal** on declared context | `apps/api/app/safety/population.py`, `apps/web/src/lib/safety/population.ts`; tests `test_population_gate.py` (34), `population-gate.test.ts` (23) |
| Pregnancy | Yes — refusal | same |
| Lactation | Yes — refusal | same |
| Renal impairment (moderate/severe) | Yes — refusal | same |
| Hepatic impairment (moderate/severe) | Yes — refusal | same |
| Replacement of a qualified clinician's judgement | Never claimed | `docs/clinical/INTENDED_USE.md` |
| A definitive verdict where data/provenance is insufficient | Fail closed | confidence gate; confirm queue; H-09 gate |
| A definitive "safe" verdict when a molecule is not covered by the corpus | **Not fully** — UI coverage disclosure open (**HRD-11**) | TD-20 |
| Clinical validation / regulatory approval claims | Must not be made | `docs/RELEASE_READINESS.md` |

**Boundary not clinically approved.** The exclusion list above is the
engineering default (`POPULATION_GATE_CODES`), deliberately over-inclusive,
pending HRD-10. Undeclared patients are not gated — absence of a declaration is
not evidence of an adult.

**What the refusal says:** no interaction, contraindication or dose assessment
was made, and that is not a statement that the prescription is safe; a
qualified pharmacist or physician must review it. A refused verdict blocks
plan generation.
