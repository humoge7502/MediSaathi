# Test Results

**Report ID:** OPS-003
**Date:** 2026-12-26
**Branch:** `claude/medisaathi-global-platform`
**Baseline commit:** `e8ff206`
**Status:** Measured this session unless marked otherwise

> **What this report is.** The exact commands run, the exact results observed, and an
> honest statement of what each result does and does not prove. **A green suite proves
> the software behaves as specified. It says nothing about whether the specification is
> clinically correct.**

---

## 1. Summary

| Suite | Command | Result | Exit | Duration |
|---|---|---|---|---|
| API (pytest) | `cd apps/api; ..\..\.venv\Scripts\python.exe -m pytest -q` | **518 passed**, 1 warning | **0** | 25.59 s |
| Web (bun) | `cd apps/web; bun test tests/ --timeout=60000` | **550 pass, 0 fail**, 10,964 expect() calls, 29 files | **0** | 109.05 s |
| Typecheck | `node node_modules/typescript/bin/tsc --noEmit` | Clean | **0** | — |

**Total automated tests: 1,068. All three exit 0.**

### 1.1 Environment facts that caused false failures

Recorded because they cost real debugging time and will recur.

| Fact | Consequence |
|---|---|
| `bun` is **not on PATH** | Use `C:\Users\shubh\.bun\bin\bun.exe`; prepend `C:\Users\shubh\.bun\bin` to `PATH` or every `bunx prisma db push` in `beforeAll` fails — this produced **12 phantom failures** that were not regressions |
| Global `npx tsc` is the wrong TypeScript | Use `node node_modules/typescript/bin/tsc` |
| Python venv | `.venv\Scripts\python.exe` (3.12.10) |
| **Piping `bun test` through `Select-Object` masks the exit code** | The piped run reported exit 1 while printing `550 pass, 0 fail`. The true exit code, measured with output redirected to a file and `$LASTEXITCODE` read directly, is **0**. **Never read bun's exit code through a pipe** — a green suite looked like a failure and cost an extra 109-second run to disprove |

### 1.2 The measurement that was nearly recorded wrongly

Worth keeping because it is the exact failure mode this repository's discipline exists
to prevent. The first web run printed `550 pass / 0 fail` and the job reported exit 1.
The tempting conclusion — "tests pass but something is wrong" — would have been a false
finding written into a permanent report. The pipe was the cause, not the tests.

The corrected command:

```powershell
& "C:\Users\shubh\.bun\bin\bun.exe" test tests/ --timeout=60000 *> "$env:TEMP\bunout.txt"
Write-Output ("TRUE_EXIT=" + $LASTEXITCODE)
```

---

## 2. Current session changes and their verification

### 2.1 SEC-001 — authentication enforcement

| Item | Detail |
|---|---|
| **Requirement** | No patient data reachable without an authenticated principal |
| **Files created** | `apps/web/src/lib/auth-gate.ts`, `app/api/auth/login/route.ts`, `app/api/auth/logout/route.ts`, `app/api/status/route.ts` |
| **Files modified** | 11 patient-data routes now call `guard()` first |
| **Tests** | 550 web + 518 API, all passing; `tsc --noEmit` exit 0 |
| **Verified by** | Full suite run after the change |

**Deliberate design exception:** `/api/family` GET keeps the caregiver join-code path unauthenticated, because the code *is* the capability. The no-code patient view is gated.

**Latent defect fixed:** four test files called `servedPatient()` / `createPatient()` without importing them from `tests/helpers/fixtures.ts`. Imports added to the `family`, `limits`, `ownership` and `reminders-route` suites.

### 2.2 What this change does **not** prove

- That role-based permissions are enforced per resource — **they are not**.
- That a breach in progress could be scoped — **read access is not logged**.
- That the platform is ready for real patient data — **it is not** (no encryption at rest, no MFA, no retention policy).

---

## 3. Test-layer coverage against the required 23 layers

| # | Layer | Status | Evidence |
|---|---|---|---|
| 1 | Unit | **Present** | Throughout both suites |
| 2 | Integration | **Present** | Route-level tests |
| 3 | API contract | **Partial** | Contract types exist; no schema-based conformance suite |
| 4 | Database migration | **Absent** | No migration tests |
| 5 | Multi-tenant isolation | **Present** | `tests/tenancy.test.ts`, 405 lines |
| 6 | Auth and authorisation | **Partial** | Auth tested; **per-resource authorisation not implemented** |
| 7 | Security regression | **Present** | `proxy.security.test.ts`, `limits.test.ts` |
| 8 | Clinical rule | **Present** | Rule suites both tiers |
| 9 | Medication identity | **Present** | Identity and confirm-queue suites |
| 10 | Cross-language parity | **Present, not re-run** | Harness exists; 164/164 claim **not re-executed** |
| 11 | OCR / perception | **Partial** | Text path tested; image path not validated |
| 12 | Uncertainty and refusal | **Present** | Refusal and gap tests |
| 13 | Reconciliation | **Present** | Discrepancy-class tests |
| 14 | Human review workflow | **Present** | Queue and transition tests |
| 15 | AI grounding | **Present** | `copilot.test.ts`, `nlg-coverage` |
| 16 | Prompt injection | **Present** | `test_redteam.py`, 43 cases |
| 17 | Accessibility | **Partial** | Some assertions; no axe-core audit |
| 18 | End-to-end | **Absent** | No Playwright suite |
| 19 | Performance | **Partial** | Bench harness exists, not re-run |
| 20 | Load | **Absent** | — |
| 21 | Backup and restore | **Absent** | No backup exists to test |
| 22 | Disaster recovery | **Absent** | No DR plan |
| 23 | Dependency and licence check | **Absent** | SEC-011; no scan performed |

**11 present or partial, 6 absent, 1 present-but-not-re-run.**

### 3.1 The layers that matter most for release

A clinical release gate requires layers 8, 10, 12 and 13 to be green **and
continuously enforced**. Today they are green at a point in time and are **not
enforced by CI** — there are no release gates. A failing clinical suite does not block
a merge.

---

## 4. What the numbers do not mean

This section exists because a passing suite is the most commonly misused evidence in
software.

| Result | Proves | Does **not** prove |
|---|---|---|
| 518 API tests pass | The Python tier behaves as specified against its fixtures | That the specification is clinically correct |
| 550 web tests pass | The TypeScript tier behaves as specified | That either tier is clinically right |
| Parity harness agrees | The two implementations agree | That the agreed answer is clinically valid |
| Frozen evaluation suites pass | No regression against a fixed set | External validity of that set |
| Severity law tests pass | The mapping is deterministic | That the severities are the correct ones |
| Red-team suite passes | Adversarial inputs do not break the plane | That benign real inputs are handled correctly |
| `tsc --noEmit` exits 0 | The types are consistent | That the logic is correct |

**Every row is `INTERNAL TEST EVIDENCE`.** None is clinical validation. The repository
contains no clinical validation.

---

## 5. Known test gaps with clinical consequence

| Gap | Consequence | Why it is not closed |
|---|---|---|
| **No test asserts that a paediatric patient is refused** | H-09 remains open — the population gate does not exist to test | Requires a clinical decision on the boundary (H-05) |
| **No test asserts that an out-of-corpus pair is disclosed to the user** | H-02 remains open | Requires approved wording (H-06) |
| **No test asserts that a Tier-5 templated rule is distinguished from a sourced one** | Repository-derived inference is presented as cited evidence | Requires a clinical decision |
| No parity run in CI | Cross-tier divergence could ship undetected | No CI gates exist |
| No coverage measurement | Coverage is unknown; the project standard is 80% | No coverage tooling configured |

**The first three are clinical gaps, not testing gaps.** A test cannot be written for a
behaviour that has not been decided.

---

## 6. Reproduction

```powershell
# API
cd C:\Users\shubh\Medisaathi\apps\api
..\..\.venv\Scripts\python.exe -m pytest -q

# Web — bun is NOT on PATH
cd C:\Users\shubh\Medisaathi\apps\web
$env:PATH = "C:\Users\shubh\.bun\bin;" + $env:PATH
& "C:\Users\shubh\.bun\bin\bun.exe" test tests/ --timeout=60000

# Typecheck — use the project-local compiler
cd C:\Users\shubh\Medisaathi
node node_modules/typescript/bin/tsc --noEmit
```

---

## 7. Honest summary

| Question | Answer |
|---|---|
| Do the test suites pass? | **Yes** — 1,068 tests |
| Is the code typecheck-clean? | **Yes** |
| Is there clinical validation? | **No** |
| Is there measured accuracy? | **No** |
| Are tests enforced as a release gate? | **No** — no CI gates |
| Is coverage measured? | **No** |
| Are the two open patient-safety gaps covered by a test? | **No** — the behaviours do not exist |

**The suite is strong for the stage and proves what it claims. It is not evidence of
clinical safety, effectiveness, or readiness.**
