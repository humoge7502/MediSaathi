# INDEPENDENT REVIEW — security and correctness audit (Startup Lifecycle audit phase)

**Document ID:** AUD-REV-001
**Date:** 2027-01-01
**Branch:** `claude/medisaathi-global-platform` · **Scope:** changes since 2026-12-28 (web `src/lib`, web `src/app/api`, the four Prisma migrations, Python `tools`) · **Base:** `master`
**Status:** performed; every confirmed finding fixed and tested; rejected findings recorded with evidence. This is a code review, not a penetration test and not a clinical or regulatory review. Release decision unchanged: **NOT READY FOR EXTERNAL PILOT**.

## 1. Independence and method

The author of the change set did **not** approve it. Two reviewers ran as isolated
subagents in fresh contexts, with no access to the author's reasoning:

- **Security review** — authorisation on routes, tenant isolation (IDOR via
  `patientId` / `prescriptionId` / `consentId` / `assigneeId`), unvalidated input,
  error oracles, audit attribution, rate limiting on new write routes, secret
  exposure, unsafe HTML.
- **Correctness review** — logic bugs (comparisons, off-by-one, wrong field,
  missing transaction, races, defaults, nullability, date/timezone boundaries),
  pagination/limit clamps, inconsistent error paths, tests weaker than docs.

Every finding was then re-checked by the author against the code before acting:
a finding is only listed as *confirmed* when the quoted code path exists. Review
findings that did not survive verification are recorded in §3, not silently dropped.

**Not covered:** every route in the application, dependency CVE scanning,
penetration testing, load testing on a live database, clinical content review,
deployment configuration.

## 2. Automated scans (local, 2027-01-01)

| Tool | Target | Result |
|---|---|---|
| `semgrep` 1.190.0 `p/python` | `apps/api/app`, `tools` | 151 rules / 58 files — **0 findings** |
| `semgrep` 1.190.0 `p/typescript` | `apps/web/src/lib`, `apps/web/src/app/api` | 74 rules / 130 files — **0 findings** (large generated safety tables over the 1 MB scan limit skipped by the rule) |
| `bandit -r apps/api/app tools` | 13 582 LOC | before: 0 High / 3 Medium (`B608` SQL string at `tools/backup_sqlite.py:96`, `tools/retention_report.py:82-83`) → fixed; **after: 0 High / 0 Medium / 46 Low** (asserts, subprocess with fixed arg lists, non-crypto PRNG — reviewed as not security-relevant here) |
| `gitleaks` 8.30.1 `git` on `master..HEAD` | 179 commits | 2 hits, both `generic-api-key` on fixed **test fixture** constants (`apps/api/tests/test_api_auth.py:9`, `apps/api/tests/test_rate_store.py:25`). `.gitleaks.toml` allowlists those two literal fixture values only (never whole paths); re-run: **no leaks found**. Rule still detects a synthetic key (checked with a temp file). |

## 3. Security review — 6 raised, 0 confirmed (all rejected on evidence)

| # | Raised finding | Verdict | Evidence that rejects it |
|---|---|---|---|
| S1 | `GET /api/consents` IDOR | Rejected | `listConsents` calls `requireClinical` then `patientInOrg(principal, patientIdRaw)` (`src/lib/consents.ts:76-85`), which does `patient.findFirst({ id, organizationId })` and throws 404. |
| S2 | `GET /api/patients/history` IDOR | Rejected | `medicationHistory` looks up `{ id, organizationId: principal.organizationId }` and throws 404 (`src/lib/medication-history.ts:93-97`). |
| S3 | `GET /api/patients/care-team` IDOR | Rejected | `listCareTeam` calls `patientInOrg` first (`src/lib/care-team.ts:59-60`). |
| S4 | `GET /api/follow-ups` IDOR | Rejected | `listFollowUps` calls `patientInOrg` first (`src/lib/follow-ups.ts:197-198`). |
| S5 | XSS via stored queue comment | Rejected | Comments render as React text (`{c.body}` in `src/components/app/console.tsx:574`), which React escapes; the only `dangerouslySetInnerHTML` in the app is the constant `THEME_BOOT_SCRIPT` in `src/app/layout.tsx:104`. |
| S6 | Biased family-code alphabet | Rejected | `familyCode()` draws `Uint32Array` values and discards any draw `>= limit` (largest multiple of the alphabet length) before `%` (`src/lib/join-code.ts:29-44`) — rejection sampling is already in place. The file is also in an unclaimed uncommitted lane and was not touched. |

## 4. Correctness review — 10 raised, 10 confirmed and fixed

| # | Confirmed defect | Severity | Fix applied | Test evidence |
|---|---|---|---|---|
| C1 | `resolveQueueField` read `state` outside the transaction and updated by `id` only, so two concurrent resolutions could both write receipts/transitions and the losing route still overwrote the prescription | High | Interactive `$transaction` with compare-and-set `updateMany({ where: { id, state: "pending" }, … })`; loser returns `{ replayed: true }`; `api/queue/route.ts` handles `replayed` with the same `already_resolved` response + `queue.replayed` audit and no re-screen | existing replay tests pass (no deterministic concurrency test added — see §5) |
| C2 | `reconciliationSummary` used `meds.find(...)` — one reported name mentioning two plan medicines marked only the first as reported | Medium | `meds.filter(...)`, every match added; `matchedMedicationId` is the first match | new test in `tests/reconciliation.test.ts` |
| C3 | `listResolvedQueueRecords` / `listEscalatedQueueRecords` filtered `prescription: { patientId }` without the `claimedAt !== null` half of `prescriptionInScope` | Medium | added `claimedAt: { not: null }` to both nested filters | new test in `tests/queue-review.test.ts` |
| C4 | `resolveFollowUp` checked status then updated unconditionally — a concurrent second resolve could overwrite the first outcome | Medium | compare-and-set `updateMany({ where: { id, organizationId, status: "open" } })`; `count !== 1` → 409; row re-read by id | existing one-shot 409 test passes (no concurrency test) |
| C5 | `listConsents` summary was derived from the 200-row page — a type whose newest record is older than the page read as `current: null` | Low | per-type `findFirst` newest record + `groupBy` counts, independent of the page | new test with 205 rows + an older `care_management` record |
| C6 | `listFollowUps` counts were counted from the filtered, truncated page (`?status=open` always reported `done: 0`) | Low | `groupBy(["status"])` over the patient's whole organisation scope, ignoring filter and take | assertions added to the existing filter test |
| C7 | `listApprovalRecords` ordered `decidedAt asc` with `take: 200` — newest receipts silently dropped from `allValid` | Low | removed the page clamp; every record for the prescription is returned (docs updated) | new test inserting 205 receipts (all valid, all returned) |
| C8 | `SECURITY_ACTIONS` omitted `staff.invitation.accepted` — a redeemed invitation never appeared in the admin digest | Low | added the action to the allow-list; docs updated | seed row + expectations updated in `tests/security-digest.test.ts` |
| C9 | `parseDueAt` range check used local `getFullYear()` — UTC boundary dates rejected in a positive-offset timezone | Low | `getUTCFullYear()` | new boundary test in `tests/follow-ups.test.ts` |
| C10 | `tools/retention_report.py` parsed `--now` outside the error path (invalid value → traceback, exit 1) and a naive value was read as local time; B608 SQL string flagged by bandit | Low | `_parse_now()` — aware UTC (naive = UTC), invalid → `ERROR` + exit 2; `build_report` treats naive `now` as UTC; table identifiers quoted via `_quote_identifier` with `# nosec B608` notes | new pytest `test_cli_invalid_and_naive_now`; bandit Medium 0 |

Docs updated for the changed behaviour: `docs/FOLLOW_UPS.md`,
`docs/APPROVAL_RECORDS.md`, `docs/SECURITY_MONITORING.md`, `docs/DATA_RETENTION.md`
unchanged (its CLI text already said `--now` takes an ISO instant).

## 5. Residual risk and what this review is not

- **Concurrency (C1, C4):** the fixes are compare-and-set predicates inside a
  transaction; SQLite serialises writers. No stress test of two simultaneous HTTP
  requests was added — the behaviour is reasoned from the code plus the existing
  sequential replay/409 tests. A load test on a real deployment remains open.
- **Reviewer independence:** the two reviewers had separate contexts and did not
  see the author's reasoning, but they are the same model family. This is not a
  substitute for a human security review — none has happened; PR #1 is still
  open for a human integrator.
- **46 Low bandit findings** remain (assert statements in scripts, subprocess
  calls with fixed argument lists, non-cryptographic randomness); none was shown
  to be exploitable in this pass.
- **Release decision:** unchanged — **NOT READY FOR EXTERNAL PILOT** (see
  `docs/RELEASE_READINESS.md`; `dataset_rights` and `rule_approval` still fail by
  design).
