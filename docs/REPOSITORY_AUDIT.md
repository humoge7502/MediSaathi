# REPOSITORY_AUDIT.md — current audit findings (2026-12-27)

**Document ID:** AUD-2026-12-27
**Branch audited:** `claude/medisaathi-global-platform`
**Prior audit:** `docs/audit/REPOSITORY_AUDIT.md` (2026-09-10) — historical, superseded for findings below; do not assume it describes today.

> **Method.** Source inspection on the branch at `8420c0e`, the executed gates
> (`docs/EXECUTION_BASELINE.md` §4), GitHub PR/CI state. Every finding records
> the fields the mandate requires. Severity is engineering judgement pending
> clinical/regulatory review; nothing here is clinically validated.

| Finding | File / component | Exact problem | Severity | Evidence | Business impact | Recommended fix | Autonomous? | Test required |
|---|---|---|---|---|---|---|---|---|
| F-01 | `apps/api/app/verdict.py`, `apps/web/src/lib/safety/engine.ts` | A declared paediatric/pregnancy/renal/hepatic patient was screened against adult maxima and could receive a definitive `pass` (H-09) | **Critical** | H-09 in `docs/clinical/CLINICAL_RISK_MANAGEMENT.md`; now a gate in both tiers | Direct patient harm | **Fixed** 2026-12-27: population gate refuses before any finding (both tiers) | Yes | `test_population_gate.py` (34), `population-gate.test.ts` (23), boundary equality test |
| F-02 | `data/interactions.csv`, `data/brands.csv` (`aware_class`), `qt_prolonging.csv` | NonCommercial / licence-encumbered data drives clinical outputs; commercial use prohibited | **Critical** | `data/sources.json`, `data/dataset_approval.json`, `docs/DATA_QUARANTINE_REGISTER.md` — 7 of 8 clinical datasets blocked | Product unsellable | **Blocked**: licence or replacement (HRD-01–09); gate makes a commercial build fail | **No** — commercial/legal decision | Gate: `tools/check_dataset_approval.py`; tests `test_dataset_approval.py` (25) |
| F-03 | `data/contraindications.csv` | 571 of 1,267 rule rows carry no citation tag | **High** | measured by parsing `note` citation tag; `docs/CLINICAL_DATA_PROVENANCE.md` | Unattributable clinical rule — defensibility + licensing | **Open** — attribute/retire (HRD-03, clinical lead) | Partial (attribute is pharmacist work) | Provenance gate per row (once attributed) |
| F-04 | all patient-data routes (pre-fix) | No authentication enforced (SEC-001); anonymous owner principal | **Critical** | fixed earlier on branch (`571ba01`, `e8ff206`), `auth-gate.ts` | Unauthorised patient-data access | **Fixed**: `guard()` default-deny, exact allowlist, fail-closed | Yes | `tests/auth-gate.test.ts` (16), `auth-gate-decisions.test.ts` (13) |
| F-05 | `apps/web/src/lib/auth-gate.ts`, all routes | Roles existed but no route checked them — any authenticated user could do anything | **High** | `guardWith(capability)` + `CAPABILITY_ROLES` added 2026-12-27 | Privilege escalation | **Fixed**: least-privilege capability gate; policy provisional (**HRD-18**) | Yes (policy approval human) | `auth-gate.test.ts` role tests + bare-`guard()` regression gate |
| F-06 | `apps/api/tests/*`, `middleware_security._WRITES` | Process-global rate limiter not reset between tests — full suite intermittently 429'd | **Medium** | `test_state_roundtrip…tamil` failed with `NoneType` then passed on rerun | False-red CI, distrust | **Fixed**: autouse conftest fixture resets buckets | Yes | full API suite 600 passed one run; conftest |
| F-07 | `apps/web/src/lib/session.ts` | Session expiry/revocation/token-hash logic untested | **Medium** | named gap in SECURITY_TEST_REPORT | Auth bypass defect could ship | **Fixed**: `tests/session.test.ts` (8) | Yes | included |
| F-08 | `tools/backup_sqlite.py` (did not exist) | No backup tooling; `cp` of a live WAL DB is unsafe | **Medium** | `docs/BACKUP_AND_RECOVERY.md` | Data loss, no recovery | **Partly fixed**: WAL-safe backup/verify/restore utility + tests; no schedule/off-host/encryption/retention | Yes (tools) / No (policy) | `test_backup_sqlite.py` (7) |
| F-09 | PR #1 / CI | Branch `CONFLICTING` with master; CI red (ruff, stale snapshot, e2e seed) | **High** | `gh pr view`; run `51954880270` | Unmergeable, unverifiable | **Fixed**: merged origin/master (LF hashing + licence detection), fixed demo-check for H-09; PR `MERGEABLE/CLEAN`, CI green | Yes | CI run 52135919352 success |
| F-10 | docs (`DATASET_REGISTER`, `CLINICAL_RISK_MANAGEMENT`, etc.) | Stale/wrong claims: salad CLEAR, dose_caps CLEAR, H-09 "control absent", NOTICE "missing" | **Medium** | measured corrections in `docs/DATASET_REGISTER.md` §5; risk table fixed | Misleads diligence/review | **Fixed** docs | Yes | `tools/check_claims.py`; manifest tests |
| F-11 | `docs/clinical/CLINICAL_RISK_MANAGEMENT.md` | No clinician-approved rule (T6 = 0); no appointed reviewer; rule registry absent | **High** | tracker P2-7; HRD-12 | Cannot claim clinical approval | **Open** — human | **No** | Rule approval workflow (doc only) |
| F-12 | corpus coverage | 83 of 583 molecules addressed by no rule; UI silent on finite coverage (H-02) | **High** | TD-20; HRD-11 | "No interaction found" reads as clean | **Open** — disclosure wording (clinical) | No (wording) | disclosure test once approved |
| F-13 | platform | No encryption at rest; no shared rate limiting; no centralised monitoring | **Medium** | `THREAT_MODEL.md` T15/T20; TD-7/TD-18 | Breach exposure; multi-worker limits fragment | Open engineering | Yes for shared limiter/encryption; policy for keys | to add |
| F-14 | `apps/web` client | No retention/deletion workflow | **Medium** | tracker P3-5; privacy decision open | Non-compliance with erasure | Open — privacy decision | No | erasure test after decision |
| F-15 | `apps/web/src/lib/ai/*` | No pinned model-version register; no monitored AI failure logging | **Medium** | `docs/AI_MODEL_REGISTER.md` | Non-reproducible AI output | Open engineering | Yes | model register populated |
| F-16 | regulatory | No classification under India MDR-2017 (or any jurisdiction); CDSCO 21 Jul 2026 guidance unverified | **High** | `docs/REGULATORY_ASSESSMENT_INDIA.md`; HRD-13, P4-4 | Cannot market in India | **Open** — regulatory professional | No | written classification opinion |
| F-17 | enterprise | Single-patient-per-org model; no org registration/branches/roles UX or pharmacist workflow | **High (for B2B)** | `docs/ARCHITECTURE_CURRENT.md` §6; tracker P5-1/2 | Cannot sell to clinics as multi-user product | Open — build Phase Five | Yes (large) | tenancy tests for multi-patient |
| F-18 | business | No customers, interviews, revenue; no pricing approved; billing not built | **Critical (for investment)** | `docs/RELEASE_READINESS.md`; HRD-16 | No traction to invest in | **Open** — founder | No | — |
| F-19 | paths | Several mandated deliverable paths were absent (clinical, security, regulatory, AI docs) | **Low** | now created as pointers/substantive docs | Governance readability | **Fixed** 2026-12-27 | Yes | `check_claims` docs gate |
| F-20 | local commit | Changes were local only; branch 40+ commits ahead | **Medium** | `git rev-list` showed 41 ahead at audit | Work lost if not pushed | **Fixed**: pushed to PR branch, CI green | Yes | remote head = local head |

## Release implication

The software gates pass (API 600, web 655, parity 164/164 v13, typecheck/lint, eval gate, claims gates) and several critical engineering controls were added this pass. **That does not move the release status** — it remains
**NOT READY FOR EXTERNAL PILOT** (`docs/RELEASE_READINESS.md`) because data rights, clinical approval and regulatory classification remain unresolved, and there are no customers or revenue.

## What this audit is not

Not an independent audit, not a penetration test, not clinical validation, not a
regulatory determination. Findings are the repository's own honest record as of
this date; verify against code before acting.
