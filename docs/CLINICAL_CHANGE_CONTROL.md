# CLINICAL_CHANGE_CONTROL — how a change to a clinical rule or table is gated

**Document ID:** CLIN-CHG-001
**Version:** 1.0
**Date:** 2026-12-27

> Not a certified change-control procedure. It describes the gates that exist in
> the repository today and where a change still depends on a human decision.

---

## 1. What counts as a clinical change

- Any edit to a rule table (`data/interactions.csv`, `contraindications.csv`,
  `data/reference/dose_caps.csv`, `qt_prolonging.csv`, `salad_confusables.csv`,
  `brands.csv`, `sources.json`, `dataset_approval.json`).
- Any change to the deterministic engines (`apps/api/app/safety/*`,
  `apps/web/src/lib/safety/*`) or the verdict law (`verdict.py`,
  `engine.ts`).
- Any change to the population boundary (`POPULATION_GATE_CODES`) or wording.
- Any change to what a verdict displays as a clinical claim.

## 2. Gates that must pass for a change

| Gate | Command | What it protects |
|---|---|---|
| Data identity / self-consistency | `make data-check` | one identity per drug; no brand keyed to another; generated tables match; manifest matches bytes; **dataset approval structural gate** |
| Cross-engine parity | `python eval/parity/parity.py` and `bun run parity` | both planes agree on 164 shared cases (currently law v13) |
| API tests | `pytest apps/api -q` | safety plane, gate law, population gate, red-team, properties |
| Web tests / typecheck / lint | `bun test tests/`, `bun run typecheck`, `bun run lint` | mirror plane, routes, security tests |
| Eval regression gate | `python eval/regression_gate.py` | floors + exact stale-set |
| Documented numbers | `tools/check_claims.py` | docs don't quote stale counts |
| CI | `.github/workflows/ci.yml` | secrets scan, dependency review, container, e2e, audit |

## 3. Change that needs a human decision

| Change | Authority |
|---|---|
| Add / change a clinical rule | named qualified clinical reviewer (**HRD-12**) — none exists |
| Change which patient is outside the validated population or the refusal wording | clinical lead (**HRD-10**) |
| Change a dataset's licence status in `dataset_approval.json` | founder + counsel; **the gate rejects a signed blocked entry** |
| Change the role capability policy | HRD-18 |
| Change intended use / a regulatory claim | regulatory professional + founder (HRD-13/14) |

## 4. Versioning

- The parity corpus is versioned (`PARITY_VERSION`, currently 13). A change that
  alters expected verdicts re-seals the corpus and bumps the version in both
  runners; both read the same file and must agree.
- The dataset manifest is **derived from disk** (`ml/manifest.py`), not hand-
  edited; a change to tracked bytes is verified by `make data-check`.
- Evidence runs each carry a manifest under `eval/runs/`; they are never edited
  retroactively.

## 5. What does not exist

A formal change advisory board, signed change records, a rule registry
(HRD-12), and regulatory-grade traceability. The repository-level gates above are
engineering controls, not a QMS.
