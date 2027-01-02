# Decision brief: fail closed when required safety inputs are missing

**To:** CTO / Head of Product · **From:** Clinical Safety Review · **Date:** 30 December 2026
**Source:** clinical-safety review memo; commit `48fc55a`. **Status:** decision requested for the full input-completeness programme; the server-authoritative patient-context subset and the regimen population gate are implemented and tested after this review (see update at end). No clinical rule, threshold, or population boundary has been changed.

## Decision requested

Approve a **fail-closed input-completeness change** in both deterministic tiers. Where required information is absent, unreadable, unsupported, or contradictory, the engine must return an explicit **not-evaluated / confirmation** state and route the case to qualified human review — never `pass`, `safe`, or another definitive verdict. This is an engineering completeness decision, not a clinical decision or a new population boundary.

## Why now

Confirmed at `48fc55a` by source inspection and, for Python, in-process probes:

- **Patient context is not carried.** The verify screen starts with `contexts=[]`; `/api/verify` uses only the request body. Stored age and contexts never merge. A registered child or pregnant patient can receive adult-ceiling results.
- **Absence reads as clean.** Empty context is treated as in-population; clean medicines pass with age, renal, hepatic and pregnancy status unknown. 286 of 583 formulary molecules lack a dose-cap row and are classified clean. Missing frequency suppresses dose-cap and interval checks: `Folitrax 10` and `Doxy-1 100 mg` passed without a queue item or hazard.
- **Contradictions and unknown products are absorbed.** `Cetzine 10 OD BD` reduces to OD; `Dolo 650 Extra OD` resolves to Dolo 650 and passes.
- **One safety surface lacks the population gate.** A clean regimen with a declared pregnancy context returned `pass` and could appear beside a refused base verdict (fixed 2026-12-30 — see implementation update).

A popup or banner behind a definitive verdict leaves the unsafe pathway intact.

## Proposed controls

1. **Completeness gate inside both deterministic engines.** Before verdict assembly, require the inputs each check needs. Missing, unparseable, unsupported, or conflicting inputs produce a machine-readable uncertainty state and route through the existing confirmation/review path. Remove every default where absence becomes `clean` or `pass`.
2. **Server-authoritative patient context.** Load the active patient's stored `ageYears` and contexts, merge them with visit declarations, and reject or queue conflicts. Map age only to existing `age_under_*` bands; do not rely on a web toggle or popup to make that decision.
3. **Coverage honesty.** Distinguish "no rule / no data" from "clean". No dose-cap row, missing per-component strengths, unparseable strength or frequency, and unresolved identity are unscreened — not checked and clean.
4. **Contradiction detection.** Detect multiple distinct frequency or strength tokens and context/age conflicts before rules run; queue them.
5. **Apply the gate to every safety surface**, including the longitudinal regimen screen and its Python mirror; suppress definitive sub-verdicts when the base verdict is refused. Keep plans blocked while a queue item is open. A popup acknowledgement cannot supply missing clinical input, override a queue, or convert uncertainty into a definitive verdict.

## Tests and acceptance

- For every trigger above, assert the result is **not** a definitive pass: profile age/context propagation, empty context, missing cap row, missing frequency, unknown-product containment, conflicting tokens, and the regimen path.
- Route tests: stored child age or pregnancy plus a clean prescription must not pass; confirmation re-screening retains context; open uncertainty blocks plan creation; refusals and queues carry a stable reason and audit event.
- Add Python/TypeScript parity for missing-information outcomes, not only boundary constants. Update tests that pin empty-context runs as non-refusing; otherwise they protect the defect.
- Acceptance rule: no definitive verdict where a required input is absent; no dismissible warning counts as a control.

## Evidence status and sign-off

The findings are code- and probe-level engineering evidence, not clinical validation. At review time Python behaviours were executed; TypeScript mirrors were source-confirmed, not executed, and no end-to-end web profile-propagation test had been run. The server-authoritative patient-context subset and the regimen population gate in both mirrors are now implemented and tested (update below); the remaining completeness controls are not implemented and their proposed tests are not yet written.

Still requiring human sign-off: **HRD-10** (clinical lead — population boundary and refusal wording remain unchanged and unapproved); **HRD-11 and HRD-12** (clinical governance — coverage-disclosure wording and any future clinical rule or threshold; none proposed here); **product/clinical operations** (making "missing input means not evaluated" the patient-facing policy and confirming the qualified-review route and ownership); and **risk acceptance** (none accepted by this brief; clinical validation and regulatory claims remain out of scope).

> **Boundary note — preserve unchanged.** "Boundary not clinically approved. The exclusion list above is the engineering default (`POPULATION_GATE_CODES`), deliberately over-inclusive, pending HRD-10. Undeclared patients are not gated — absence of a declaration is not evidence of an adult." This brief does not alter that boundary. The proposed completeness control is separate from the population gate and treats absent information as unresolved, not as evidence of any excluded or included population. No clinical decision is delegated to popups, and no popup may resolve a missing input into a definitive verdict.

## Implementation update — 2026-12-30

- **Control 2 implemented (web):** `src/lib/patient-contexts.ts` merges the selected patient's stored contexts and age-derived existing `age_under_*` band with additive visit declarations. `/api/verify` applies it before the safety plane and persists the merged provenance. `/api/plans` re-screens legacy pass records with the current patient profile and returns 409 if the screen refuses. The browser cannot remove stored context.
- **Partial control 5 (base suppression):** `applyRegimenEscalation` now returns no regimen sub-verdict when the base report is refused, so the UI cannot announce a regimen pass beside a population refusal.
- **Regimen surface closed (2026-12-30):** both `screen_regimen` (Python) and `screenRegimen` (web) apply the existing population gate before any field or finding rule; an out-of-population read returns `refused` with no findings and explicit provenance. `ml/regimen.py` now passes declared contexts into `assemble` for the single-prescription evaluation arm as well. Tests loop every `POPULATION_GATE_CODES` entry over clean and would-be-contraindication reads; combination-contraindication coverage is preserved with the non-gated `long_qt_history` context.
- **Evidence:** `apps/web/tests/verify-patient-context.test.ts` — 8 tests / 45 assertions: age-band boundaries, merge order/dedup, child with empty toggles, stored pregnancy, additive visit context, clean adult control, legacy pass child plan blocked, refused-base regimen suppression. Verification/plan/population/regimen/ownership affected suites 100/100. Regimen gate: `apps/api/tests/test_regimen.py` adds the every-code clean/harmful refusal test and checks both `ml/regimen.py` arms; `apps/web/tests/regimen-combination.test.ts` adds the web every-code gate loop; focused regimen/population suites 56 Python and 39 web tests pass. The population boundary/wording remain HRD-10 decisions; missing age/context, dose-cap coverage, missing frequency/strength, unknown-brand containment and contradictory-token handling remain unimplemented.
