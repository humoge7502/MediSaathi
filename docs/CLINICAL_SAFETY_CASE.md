# CLINICAL_SAFETY CASE — the argument, and how much of it is evidenced

**Document ID:** CLIN-SC-001
**Version:** 1.1
**Date:** 2026-12-30
**Status:** **INCOMPLETE / UNAPPROVED** — an engineering working draft, not a signed safety case

> A safety case is a structured argument that a system is acceptably safe for a
> defined use. This draft sets out the argument the repository can support today
> and marks every step as supported, partial or unsupported. No qualified person
> has reviewed it; no clinical validation has been performed; nothing here is a
> regulatory submission.

---

## 1. System and intended use

- Intended use (proposed): `docs/clinical/INTENDED_USE.md` (adults; clinicians,
  pharmacists, patients/caregivers in restricted mode).
- Architecture: deterministic safety plane in two independent implementations
  (Python API tier, TypeScript web tier) over the same versioned rule tables,
  pinned by a shared 164-case parity corpus; AI only extracts/explicates
  (`docs/ARCHITECTURE_CURRENT.md`).
- Excluded populations: `docs/CLINICAL_EXCLUSIONS.md` (now enforced by the
  H-09 population gate).

## 2. The argument

| Claim | Evidence | Status |
|---|---|---|
| The AI does not make the safety decision | Two-plane law; model extracts only; parity pins the deterministic engines | **Supported by design** |
| Uncertain extraction is not turned into a confident verdict | Confidence gate (refuse <0.75; confirm 0.75–0.90); confirm queue blocks plans | **Supported by tests** (`test_gate.py`, `gate.test.ts`) |
| Out-of-population patients are not given adult-maxima verdicts | H-09 population gate, both tiers, before every finding rule; 34 + 23 tests; boundary equality test. Since 2026-12-30 the web verify/plan routes apply stored patient contexts and age-derived bands (browser toggles cannot remove them), legacy pass records are re-screened, a refused base verdict suppresses the regimen sub-verdict, and both regimen mirrors now apply the population gate before any finding; 8 route tests / 45 assertions plus the regimen-gate tests | **Implemented & tested; boundary unapproved (HRD-10)**; undeclared/missing inputs and other completeness gaps remain open |
| Interactions / contraindications / duplicates / dose limits are screened deterministically | Engine + tests + parity corpus 164/164 (law v13) | **Supported by tests, not clinical validation** |
| Rules rest on traceable evidence | `docs/CLINICAL_DATA_PROVENANCE.md` — tiers T1–T6; **T6 = 0 approved rules**; 571 of 1,267 contraindication rows uncited; 7 of 8 clinical datasets licence-blocked | **Not supported** — provenance gaps |
| A pair not in the corpus is not presented as clean | explicitly `UNKNOWN` for unresolvable identity; **UI coverage disclosure absent** | **Partial** — HRD-11 |
| All clinical rules are reviewed and approved | registry exists (`docs/CLINICAL_RULE_REGISTRY.md` — 23 families, 17,300 rules, all `draft`, T6 = 0), no reviewer appointed | **Unsupported** — HRD-12 |
| Data / models are lawfully usable in the intended market | 7 of 8 clinical datasets blocked or pending; no legal review | **Unsupported** — HRD-01…09 |
| The software behaves safely under adversarial/edge input | red-team, property tests, parity, population gate boundary tests | **Supported at engineering level** |
| Clinical performance is acceptable | **No clinical study exists** | **Unsupported / unknown** |

## 3. Hazards

Ten hazards are recorded with controls and residuals in
`docs/CLINICAL_HAZARD_LOG.md` and `docs/clinical/CLINICAL_RISK_MANAGEMENT.md`.
**No residual risk is accepted or signed.** H-09's control moved from
"absent" to "implemented, unapproved boundary" on 2026-12-27 and gained
server-authoritative stored-profile context on 2026-12-30; H-02's coverage
disclosure and the missing-input findings in
`docs/CLINICAL_SAFETY_DECISION_BRIEF.md` remain open.

## 4. Limitations

- No evidence-based clinical validation, no diagnostic/therapeutic efficacy
  claim, no regulatory approval.
- Rule sources are a mixture of tiers; a large share are repository-derived or
  uncited.
- No usability study; alert fatigue unmeasured (H-10).
- No monitoring/post-market process in operation.

## 5. Conclusion

**The safety case is INCOMPLETE.** The engineering controls that exist are
tested; the clinical, provenance, licensing and governance preconditions that
would let anyone rely on them for patient care do not exist. Under ISO 14971 the
risk file is incomplete until a qualified reviewer signs it — this is an input to
that review, not a substitute.
