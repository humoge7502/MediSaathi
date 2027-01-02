# CLINICAL_HAZARD LOG — the ten hazards, their controls and their honesty status

**Document ID:** CLIN-HAZ-001
**Version:** 1.1
**Date:** 2026-12-30
**Canonical source:** `docs/clinical/CLINICAL_RISK_MANAGEMENT.md` (full entries H-01…H-10)
**Companion:** `docs/CLINICAL_DATA_PROVENANCE.md`, `docs/HUMAN_REQUIRED_DECISIONS.md`

> **What this log is.** A one-page index of the clinical hazards already recorded
> in the risk-management file, with the *control state as measured in code and
> tests* rather than as intended. No hazard here has been signed off by a
> qualified person. Every residual risk in the source file is **"Not signed"**.
>
> **What it is not.** Not a new risk assessment, not evidence that a control
> works in clinical use, not an ISO 14971 record. The risk file says it is
> incomplete until a qualified reviewer signs it.

| ID | Hazard | Pre-control severity / probability | Control state (measured 2026-12-27) | Tests / evidence | Open |
|---|---|---|---|---|---|
| H-01 | Wrong medicine identity accepted | Critical / Occasional | **Controlled by design** — ingredient/salt/formulation/strength kept separate; confidence gate → confirm queue; identity never auto-confirmed below threshold. TD-17/19/20 identity gaps partly closed; 83 of 583 molecules still addressed by no rule (TD-20) | `tests/molecule-identity.test.ts`, `pmbjp-identity.test.ts`, `dataset-tables.test.ts`; `apps/api/tests/test_molecule_identity.py` | reviewer not appointed; UI does not show which rules key on the chosen molecule |
| H-02 | Interaction missed because a medicine is unresolvable | Catastrophic / Occasional | **Partial** — unresolvable identity yields explicit `UNKNOWN`, never silence; coverage is measurable. **UI corpus-coverage disclosure still absent** | TD-20 counts; `test_sources_manifest.py` | **H-02 open** — wording is a clinical communication decision (**HRD-11**) |
| H-03 | Contraindication missed because context not declared | Critical / Probable | **Partial** — clinical alias law maps synonyms; missing context is a visible gap. Alias coverage finite; 571 of 1,267 contraindication rows uncited (licensing + provenance) | `test_context_aliases.py`, `context-aliases.test.ts` | **HRD-03** uncited rows; **HRD-11** |
| H-04 | Severity understated | Critical / Occasional | **Controlled by design** — severity law tested; the model cannot downgrade severity | `test_severity_law.py`; `tests/context-aliases.test.ts` | — |
| H-05 | Safety finding silently suppressed | Catastrophic / Occasional | **Controlled by design** — deterministic zero-network plane; failure refuses; red-team suite | `apps/api/tests/test_redteam.py`, `test_properties.py` | — |
| H-06 | Cross-tenant data exposure | Critical / Probable | **Controlled** — `scopeFor()` requires a `Principal` (arity break is the safety property); every patient row names an org; isolation tests | `tests/tenancy.test.ts`, `ownership.test.ts` | no SQLite RLS — review-dependent |
| H-07 | Unauthenticated access to patient data | Catastrophic / Frequent | **Controlled** — `guard()` fail-closed on every patient-data route; default-deny; exact-match public allowlist; fail-closed on DB error. 2026-12-27: RBAC capability check added (`guardWith`); 2026-12-30: FastAPI tier requires a bearer service key (`MEDISAATHI_API_KEY`, >=32 chars; unset/short fails closed 503; health/readiness public) | `tests/auth-gate.test.ts` (16); `tests/session.test.ts` (8); `apps/api/tests/test_api_auth.py` (6); CI | 401 path over HTTP not tested; role-policy approval **HRD-18** |
| H-08 | Copilot fabricates a clinical fact | Critical / Probable | **Controlled by design** — answers restricted to retrieved chunks; citation verification; retrieval threshold with refusal; prompt-injection tests; output validation | `tests/copilot.test.ts`; `test_redteam.py` | emergency-escalation wording not clinically reviewed |
| H-09 | Paediatric or renally-impaired patient treated as adult-normal | Critical / Probable | **Control IMPLEMENTED 2026-12-27 in both tiers; web context hardening 2026-12-30** — `apps/api/app/safety/population.py` + `apps/web/src/lib/safety/population.ts` refuse before every finding rule; `/api/verify` and `/api/plans` now apply the selected patient's stored contexts and age-derived existing paediatric band, so browser toggles can only add context; legacy `pass` records are re-screened at plan start, a refused base verdict suppresses the regimen sub-screen, and both regimen screens now apply the population gate internally before any finding rule | `apps/api/tests/test_population_gate.py` (34), `apps/web/tests/population-gate.test.ts` (23), `apps/web/tests/verify-patient-context.test.ts` (8 tests / 45 assertions), `apps/api/tests/test_regimen.py` (population gate on clean and would-be-contraindication reads; both evaluation arms), `apps/web/tests/regimen-combination.test.ts` (same gate loop) | **boundary + wording not clinically approved (HRD-10)**; undeclared/missing age-context not gated; other missing-input gaps (dose-cap coverage, missing frequency/strength, conflicting tokens, unknown brands) remain open in `docs/CLINICAL_SAFETY_DECISION_BRIEF.md` |
| H-10 | Alert fatigue causes a real alert to be dismissed | Serious / Probable | **Partial, unmeasured** — severity banded and not all red; findings carry evidence | design; no usability study | no measured dismissal rate |

## What the log does not say

- It does not say a hazard is closed. Controls reduce probability; **no residual
  risk has been accepted by a qualified person** (`CLINICAL_RISK_MANAGEMENT.md`
  §5 — every row "Not signed").
- "Controlled by design" means the control is structural in the code, not
  validated clinically.
- The hazard log is not clinical evidence and imposes no approval.

## Cross-reference to human decisions

| Hazard | Decision blocking full closure |
|---|---|
| H-02 | HRD-11 — corpus-coverage disclosure wording |
| H-09 | HRD-10 — population boundary + wording |
| H-07 | HRD-18 — role capability policy approval |
| H-03 | HRD-03 — attribute/retire 571 uncited contraindication rules |
| All | HRD-12 — appoint a qualified clinical reviewer (T6 = 0 rules approved) |

## Change log

| Date | Change |
|---|---|
| 2026-12-27 | Initial hazard log consolidating H-01…H-10 from `docs/clinical/CLINICAL_RISK_MANAGEMENT.md`, with control state and test evidence as of commit `07c99cf`. No approval recorded. |
| 2026-12-30 | H-09 web control hardened: stored patient contexts and age-derived paediatric bands now flow through verify and plan re-screening; a refused base verdict suppresses regimen sub-verdicts. New 8-test / 45-assertion route suite. Boundary/wording remain unapproved; missing-input gaps remain open. |
| 2026-12-30 | H-09 regimen-surface closure: both `screen_regimen` and `screenRegimen` apply the existing population gate before any field/finding rule and return `refused` with no findings; `ml/regimen.py` single-Rx arm carries declared contexts. Tests cover every population code on clean and would-be-contraindication reads; combination-contraindication coverage is preserved with non-gated `long_qt_history`. Boundary/wording remain HRD-10; broader missing-input gaps open. |
