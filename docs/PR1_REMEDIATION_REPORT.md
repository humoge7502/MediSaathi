# PR #1 — finding-by-finding remediation report

**Document ID:** GOV-PR1-001
**Date:** 2026-12-27
**PR:** #1 — "MediSaathi global platform: SEC-001 auth enforcement, clinical governance and company blueprint" (open, not merged)
**Head at this report:** see `git log -1` / PR head (a77e7f2 series, branch `claude/medisaathi-global-platform`)

> PR #1's own body says it plainly: three findings "need a human, not a merge".
> This report records, for each, what engineering has done since, whether it is
> resolved, and the exact human decision that remains. **No finding below is
> marked resolved by a human; none is approved.**

---

## Finding 1 — "The corpus cannot be sold" (data licensing)

**PR #1 statement.** `data/interactions.csv` (9,660 rows) is CC BY-NC-SA 4.0;
NonCommercial forbids every revenue-generating use; four of five datasets
reaching a clinical decision are licence-encumbered.

**What was done since (engineering, autonomous)**

- `data/dataset_approval.json` — a machine-readable approval decision per dataset (16 sources), separate from provenance `data/sources.json`.
- `tools/check_dataset_approval.py` — enforces it. Structural mode passes in CI; **commercial mode fails with 7 violations**; a commercial build cannot ship a blocked source without a human changing a decision.
- 25 negative-first tests (`apps/api/tests/test_dataset_approval.py`), incl. `test_commercial_mode_fails_today`.
- Registers: `docs/DATASET_REGISTER.md`, `DATA_LICENSING_MATRIX.md`, `DATA_QUARANTINE_REGISTER.md`, `CLINICAL_DATA_PROVENANCE.md`.
- Measured corrections: `salad_confusables` 196/318 FDA/ISMP-derived (was CLEAR); `contraindications.csv` 571/1,267 uncited; interaction corpus 9,656/9,660 DDInter-derived (cannot be partially cleared); `dose_caps`/`brands` pending legal.
- Bundled full licence texts: `data/LICENSES/CC-BY-NC-SA-4.0.txt`, `CC-BY-NC-SA-3.0-IGO.txt` with provenance/SHA-256.
- `docs/HUMAN_REQUIRED_DECISIONS.md` HRD-01…09 record the licence decisions, none approved.

**Status:** **Detected, recorded, enforced — NOT RESOLVED.** The business decision (obtain a commercial licence, replace the source, or restrict to non-commercial use) is **HUMAN_REVIEW_REQUIRED: HRD-01, HRD-02, HRD-05, HRD-06, HRD-04, HRD-03, HRD-08**; the product remains unsellable until one of them is closed.

## Finding 2 — "A child receives an adult-dose verdict with no warning" (H-09)

**PR #1 statement.** Intended use excludes paediatric/renal populations; nothing in the software enforces it.

**What was done since**

- API tier: `apps/api/app/safety/population.py` + gate in `verdict.py` before every finding rule; contexts passed through all three product call sites; commit `6acaed9`.
- Web tier: `apps/web/src/lib/safety/population.ts` + gate at the top of `runSafetyPlane`; commit `b105d74`.
- 34 API tests + 23 web tests; a cross-tier test asserts the two `POPULATION_GATE_CODES` sets are equal; a control proves a clean adult still passes; confirm/rescreen survival test; plan blocked (409).
- Parity corpus re-sealed v12→v13 for 13 gated-context cases (both engines refuse; both 164/164 at v13).
- `docs/CLINICAL_HAZARD_LOG.md` records H-09 as "control implemented both tiers, boundary unapproved"; risk file residual table corrected; `demo_check.py` migrated to an in-population contraindication case.

**Status:** **Engineering control IMPLEMENTED and TESTED in both tiers — boundary and wording NOT APPROVED.** Human decision **HRD-10** (clinical lead) is required; **T6 = 0** rules approved until then; **HRD-12** (appoint a clinical reviewer) is a precondition.

## Finding 3 — "Templated rules are indistinguishable from sourced ones"

**PR #1 statement.** Part of the clinical output rests on repository-derived inference presented as cited evidence.

**What was done since**

- `docs/CLINICAL_DATA_PROVENANCE.md` defines six evidence tiers (T1 sourced … T6 clinician-approved) and records per rule family which tier it sits in; **T6 = 0**.
- Measured: 571 of 1,267 contraindication rows carry no citation tag; 3,084 interaction rows are DDInter pair/severity (T1) with repository-authored mechanism text (T3); identity law, dose-cap notes and NLG templates are T3.
- `docs/CLINICAL_SAFETY_CASE.md` marks provenance claims as **unsupported** until attributed; `docs/CLINICAL_RULE_APPROVAL_WORKFLOW.md` requires a source/version for approval.

**Status:** **Characterised in documentation — NOT RESOLVED in product.** The UI still does not label which tier produced a finding; that labelling plus attribution/retirement of the 571 uncited rows is **HRD-03** (clinical lead, pharmacist work) and **HRD-11** (coverage disclosure wording).

---

## Other PR #1 body statements (checked)

| Statement | Current state |
|---|---|
| "No clinical validation exists" | True — no clinical study; T6=0 |
| "No measured accuracy… 0 of 38 registered claims are independently validated" | True — synthetic corpus only; parity is self-consistency (TD-22) |
| "No regulatory classification" | True — preparation only; HRD-13 open |
| "No customer, interview, or revenue" | True — none recorded, none invented |
| "READ HUMAN_ACTION_REGISTER (24 actions, none performed) / UNRESOLVED_DECISIONS (10)" | Those live in `reports/global-platform/`; `docs/HUMAN_REQUIRED_DECISIONS.md` (HRD-01…18) is the consolidated, current register with `not made` for every row |
| PR #1 was red / conflicting | **Resolved**: master merged in (not force-pushed), PR `MERGEABLE/CLEAN`, CI green (run 52139112580 on `4341cca`; run 52141122724 on `a77e7f2`) |

## What this pass added on top of PR #1

Beyond the three human findings: least-privilege role enforcement (`guardWith(capability)`, provisional HRD-18); 16 gate tests + 13 decision-path tests + 8 session tests; backup utility (7 tests); rate-limiter test isolation fix; current `docs/REPOSITORY_AUDIT.md`; the mandated clinical/security/regulatory/AI/product/business/investor deliverable paths; and the licence texts.

## What is left for the owner

1. The 18 HRD rows in `docs/HUMAN_REQUIRED_DECISIONS.md` — the critical path is **HRD-15 (incorporate) → HRD-01/02 (licence) → HRD-13 (classification) → HRD-10 (population boundary) → HRD-12 (clinical lead)**.
2. **Merge PR #1** — it is mergeable and green; merging it is an explicit owner action, not done here.
3. Decide whether to keep the capability-policy default (**HRD-18**).

**Release decision unchanged: NOT READY FOR EXTERNAL PILOT** (`docs/RELEASE_READINESS.md`).
