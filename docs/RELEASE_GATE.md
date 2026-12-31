# RELEASE_GATE — the one command before a release

**Document ID:** GOV-REL-002
**Version:** 1.1
**Date:** 2026-12-31
**Tool:** `tools/release_gate.py` · **Target:** `make release-gate`
**Tests:** `apps/api/tests/test_release_gate.py` (12)

> **What this is.** The mandate's Phase Seven asks for a release gate that fails
> when required provenance is missing or unapproved clinical rules are enabled.
> Two commercial gates already existed as separate tools; this command composes
> them with the two provenance-freshness checks into one verdict, so "may this
> commit ship as a commercial release?" has one answer with the blockers named.

---

## 1. Run it

```bash
python tools/release_gate.py          # human table
python tools/release_gate.py --json   # machine-readable
make release-gate                     # same
```

Exit codes: `0` every gate passes (shippable) · `1` at least one gate fails ·
`2` an input could not be read.

## 2. What it runs

| Gate | Question | Owned by | Today (2026-12-31) |
|---|---|---|---|
| `dataset_rights` | May every clinical dataset ship in a commercial build? (`tools/check_dataset_approval.py`, commercial mode) | Human / legal | **FAIL** — 7 datasets blocked or pending (HRD-01..06, HRD-08) |
| `rule_approval` | Is every clinical rule approved by a named reviewer? (`tools/check_rule_registry.py`, commercial mode) | Human / clinical | **FAIL** — 23 rule families `draft`, T6 = 0 (HRD-12) |
| `data_manifest` | Does `data/manifest.json` match the bytes on disk? (`ml/manifest.py:verify_manifest`) | Engineering | PASS |
| `rule_registry_derived` | Is `data/rule_registry.json` derived from the shipped corpora and code? (`tools/build_rule_registry.py:diff_against_file`) | Engineering | PASS |
| `migrations_safe` | Are the Prisma migrations additive (no `DROP TABLE`/`DELETE FROM`/`TRUNCATE`/`DROP COLUMN`) and does a `CREATE TABLE` exist for every schema model? | Engineering | PASS — 34 models, 4 migrations |
| `route_guards` | Does every non-public `/api/**` route call `guard()`/`guardWith()` and honour its refusal (the “forbidden patient-data route” question)? | Engineering | PASS — 56 routes |

Today the command prints:

```
RELEASE GATE — NOT READY
  [FAIL] dataset_rights         May every clinical dataset ship in a commercial build?
         7 blocking finding(s) from the commercial dataset gate
  [FAIL] rule_approval          Is every clinical rule approved by a named reviewer?
         30 blocking finding(s) from the commercial rule-registry gate
  [PASS] data_manifest          Does data/manifest.json match the bytes on disk?
  [PASS] rule_registry_derived  Is the rule registry derived from the shipped corpora (not typed)?
  [PASS] migrations_safe        Are the Prisma migrations additive and do they create every model?
  [PASS] route_guards           Does every non-public /api route call the guard and honour its refusal?
blocking decisions: HRD-01, HRD-02, HRD-03, HRD-04, HRD-05, HRD-06, HRD-08, HRD-12
```

The human decision references come from `data/dataset_approval.json`
(`human_decision_ref` per blocked dataset) and from the rule-registry gate
(HRD-12 — no clinical reviewer appointed). A failing gate names its blockers;
a passing gate does not hide a human decision that has not been made.

## 3. What it deliberately does not do

- **It does not re-run the test suites, typecheck, lint or the browser gates.**
  CI (`.github/workflows/ci.yml`) owns those and runs them on every push; a
  release gate that takes twenty minutes is one nobody runs.
- **It is not a CI step.** A permanently red CI job is ignored. The commercial
  dataset verdict is explicitly kept out of CI for the same reason
  (`docs/DATA_QUARANTINE_REGISTER.md` §4): CI gates engineering integrity, the
  release gate gates a release.
- **It never approves anything.** Passing this gate requires the human decisions
  in `docs/HUMAN_REQUIRED_DECISIONS.md` to be closed first — a code change can
  make a gate stale, never make it pass.

## 4. What has to change for it to pass

1. **HRD-01..06, HRD-08** — settle the data rights for the 7 blocked datasets
   (licence, replacement, or a documented reduction of capability).
2. **HRD-12** — appoint a named qualified clinical reviewer; they sign rules via
   `data/rule_approvals.json` (see `docs/CLINICAL_RULE_REGISTRY.md` §8).
3. Keep `data/manifest.json` and `data/rule_registry.json` rebuilt after any
   data or code-rule change (`make data-check` already enforces both).

No ordering shortcut exists: a licence does not approve a rule and a reviewer
signature does not license a dataset.

## 5. Change log

| Date | Change |
|---|---|
| 2026-12-30 | Initial release gate (P7-6): 4 composed gates, JSON output, blocking decision refs; 8 tests; fails today by design. |
