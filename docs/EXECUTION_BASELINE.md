# EXECUTION_BASELINE.md — measured state at the start of the execution pass

**Document ID:** GOV-BASE-001
**Version:** 1.0
**Date:** 2026-12-27
**Branch:** `claude/medisaathi-global-platform`

> **What this is.** A snapshot of the repository as it actually stands, measured
> rather than remembered, so that every later claim in the tracker can be
> checked against it. Nothing here is aspiration. Where a number appears it was
> produced by a command recorded in §4, or it is marked as not measured.

---

## 1. Repository state

| Fact | Value |
|---|---|
| Branch | `claude/medisaathi-global-platform` |
| HEAD at baseline | `091ee5c` (docs: H-09 population gate now in both tiers) |
| Working tree | clean |
| Ahead of `origin/claude/medisaathi-global-platform` | 6 commits (local, not yet pushed) |
| Ahead of `origin/master` | 28 commits |
| Behind `origin/master` | 2 commits — `cf0c29b` (dataset-manifest EOL fix) and `0ccd712` (MIT licence detection, PR #2), both already merged to master and **not** yet in this branch |
| Open pull requests | **#1** (this branch). PR #2 and #3 merged 2026-12-26 |
| Open issues | none |
| Merge state of PR #1 | `CONFLICTING` — conflicts in `.gitattributes`, `LICENSE`, `NOTICE`, `README.md`, `apps/web/bun.lock`, `apps/web/playwright.config.ts`, `data/manifest.json`, `docs/TESTING.md`, `docs/patent/EVIDENCE_BINDER.md`, `eval/results/binder.json` |

The branch is **not mergeable** because master's `.gitattributes` pins `data/**`
to LF while this branch's copy pins it to CRLF. This is a real content conflict
(the two copies make opposite hash claims), not a stale-doc issue. It was
observed by attempting `git merge --no-commit --no-ff origin/master` and then
aborting (no history rewritten).

---

## 2. Application architecture (as implemented)

| Tier | Path | Stack | Role |
|---|---|---|---|
| Product app | `apps/web` | Next.js 16 fullstack, TypeScript, Prisma/SQLite | self-contained product: verify → schedule → adhere → protect → explain → measure; its own TS safety plane |
| Verification service | `apps/api` | FastAPI, Python, SQLite WAL | API tier: perception, deterministic safety engine, verdict assembly |
| Shared contracts | `packages/contracts` | Pydantic v2 | boundary models + context vocabulary |
| Data | `data/` | CSV/JSON snapshots | formularies, rules, provenance manifests |
| Evaluation | `eval/` | Python + TS runners | parity corpus, fixture eval, regression gate |
| Tooling | `tools/` | Python | data gates, generators, benchmarks |

The **two-plane law**: the AI layer extracts; a deterministic engine decides.
The same rules exist in both tiers and a shared 164-case parity corpus pins
them together.

---

## 3. Authentication and tenancy (present, not audited in this pass)

- `apps/web/src/lib/auth-gate.ts` exists: `guard()` returns a `Principal | Response`
  and fails closed; SEC-001 authentication enforcement is in the commit history
  (`571ba01`, `e8ff206`).
- The API tier has no end-user authentication of its own — it is a
  service-tier component; the product app fronts it.
- Tenant/patient isolation tests exist (`apps/web/tests/tenancy.test.ts`,
  `ownership.test.ts`, `limits.test.ts`).
- **Not measured in this pass:** a full security audit, threat model, access
  control matrix. See `docs/MASTER_EXECUTION_TRACKER.md` Phase Three — `NOT_STARTED`.

---

## 4. Verification evidence (commands and results this pass)

| Gate | Command | Result |
|---|---|---|
| API test suite | `.venv\Scripts\python.exe -m pytest apps/api -q` | **577 passed**, 1 warning, 37.35 s |
| Web test suite | `bun test tests/` in `apps/web` | **573 pass, 0 fail**, 30 files, 11,032 `expect()` calls, true exit 0 |
| Web typecheck | `bun run typecheck` | exit 0 |
| Web lint | `bun run lint` | exit 0 |
| Python lint | `ruff check apps/api packages/contracts eval tools` | All checks passed |
| Cross-engine parity | `python eval/parity/parity.py` and `bun run parity` | **164/164 at corpus law v13** both sides |
| Deterministic selftest | `bun run selftest` | 18/18 cases, 3/3 copilot gates |
| Fixture eval | `python eval/eval.py` | verdict agreement 0.973 (3 sealed-stale labels, TD-21), refusal precision 1.0 |
| Eval regression gate | `python eval/regression_gate.py` | PASSED — disagreements exactly the TD-21 sealed set |
| Documented-count gates | `python tools/check_claims.py --tier api` / `--tier web` | both OK (10 and 15 doc sites match) |
| Dataset licensing gate (structural) | `python tools/check_dataset_approval.py --structural-only` | PASS — record complete and self-consistent |
| Dataset licensing gate (commercial) | `python tools/check_dataset_approval.py` | **FAIL — 7 violations, 7 clinical sources blocked** |

---

## 5. Data licensing position

- **16** datasets recorded in `data/sources.json`; **16** approval decisions in
  `data/dataset_approval.json` (enforced by `tools/check_dataset_approval.py`).
- **7** sources block a commercial build: `interactions` (CC BY-NC-SA 4.0),
  `aware` (CC BY-NC-SA 3.0 IGO), `qt` (CredibleMeds licence), plus
  `brands`, `contraindications`, `dose_caps`, `salad` pending review.
- **7 of the 8** datasets that reach a clinical decision are blocked.
- Measured corrections made this pass: `salad_confusables` is 196/318
  FDA/ISMP-derived (was marked CLEAR); `contraindications.csv` has 571 of
  1,267 rows with no citation tag; the interaction corpus is 9,656/9,660
  DDInter-derived (cannot be partially cleared).

---

## 6. Clinical safety

- **Hazard H-09** (paediatric/renal patient screened against adult maxima,
  called "the weakest control in the risk file") now has a control in **both**
  tiers: `apps/api/app/safety/population.py` + `assemble()` gate (`6acaed9`),
  `apps/web/src/lib/safety/population.ts` + `runSafetyPlane` gate (`b105d74`).
  It refuses before any finding rule; 34 + 23 tests; boundary asserted equal
  across tiers.
- The boundary and wording are an engineering default, **deliberately
  over-inclusive and not clinically approved** (HRD-10).
- No clinical validation exists. **T6 (clinician-approved rules) = 0.**
- No regulatory classification, approval or certification exists or is claimed.

---

## 7. Documentation that exists vs the mandate's requested names

The mandate lists many deliverable paths. The repository already holds
equivalent material under different directories (e.g. `docs/clinical/`,
`docs/regulatory/`, `docs/global-platform/`, `docs/business/`, `docs/fundraising/`,
`docs/company/`, `reports/global-platform/`). Creating duplicates would be
documentation drift, so this baseline **maps** rather than copies:

| Mandate asks for | Closest existing document |
|---|---|
| `docs/REPOSITORY_AUDIT.md` | `docs/audit/REPOSITORY_AUDIT.md`, `docs/audit/PROJECT_ANALYSIS_2026-10.md` |
| `docs/ARCHITECTURE_CURRENT.md` | `docs/ARCHITECTURE.md` + this pass's `docs/ARCHITECTURE_CURRENT.md` (summary) |
| `docs/HUMAN_REQUIRED_DECISIONS.md` | created this pass (17 rows) |
| `docs/DATASET_REGISTER.md` etc. | created this pass |
| `docs/CLINICAL_INTENDED_USE.md` etc. | `docs/clinical/INTENDED_USE.md`, `CLINICAL_GOVERNANCE.md`, `CLINICAL_RISK_MANAGEMENT.md`, `CLINICAL_EVIDENCE_REGISTER.md`, `VALIDATION_MASTER_PLAN.md`, `INCIDENT_MANAGEMENT.md`, `SAFETY_ENGINE_SPECIFICATION.md` |
| `docs/REGULATORY_ASSESSMENT_INDIA.md` etc. | `docs/regulatory/INDIA_REGULATORY_ASSESSMENT.md`, `US/UK/EU/SINGAPORE_*`, `PRIVACY_COMPLIANCE_MATRIX.md`, `QUALITY_MANAGEMENT_PLAN.md` |
| `docs/SECURITY_ARCHITECTURE.md` etc. | `docs/global-platform/SECURITY_ARCHITECTURE.md`, `docs/security/SECURITY_AUDIT.md`, `docs/global-platform/PRIVACY_ARCHITECTURE.md` |
| `docs/AI_GOVERNANCE.md` etc. | `docs/ai/AI_EVALUATION.md`, `docs/clinical/FORMULARY_PROVENANCE_POLICY.md` (partial — no model register) |
| `docs/PRODUCT_REQUIREMENTS.md` etc. | `docs/PRD.md`, `docs/product/PRODUCT_STRATEGY.md`, `docs/business/PILOT_PROGRAMME.md`, `docs/business/ENTERPRISE_SALES_PLAYBOOK.md` |
| `business/*.md` | `docs/business/*.md` (BUSINESS_MODEL, PRICING_HYPOTHESES, ICP_AND_BUYER_PERSONAS, ENTERPRISE_SALES_PLAYBOOK, CUSTOMER_DISCOVERY_PLAN, PILOT_PROGRAMME, COMPETITIVE_ANALYSIS, INTERNATIONAL_GO_TO_MARKET, PARTNERSHIP_STRATEGY) |
| `investor/*.md` | `docs/fundraising/*.md` (INVESTOR_PITCH, EXECUTIVE_SUMMARY, FIVE_YEAR_FINANCIAL_MODEL, CAP_TABLE_SCENARIOS, DATA_ROOM_INDEX, DUE_DILIGENCE_FAQ, FOUNDER_WEALTH_MODEL, INVESTOR_TARGETING, USE_OF_FUNDS) |

**Genuinely absent, not merely renamed:** a clinical hazard log
(`CLINICAL_HAZARD_LOG.md`), a clinical safety case, a rule approval workflow
document, an AI model register, `docs/BACKUP_AND_RECOVERY.md`, a
`docs/ACCESS_CONTROL_MATRIX.md`, and the `investor/` directory named above.
These are tracked in `docs/MASTER_EXECUTION_TRACKER.md`.

--- 

**Post-baseline addendum (2026-12-27, same session).** The state in §1 and §8 was
the starting state of this pass. It has since changed: `origin/master` (the two
commits the branch was behind) was **merged in**, not rebased or force-pushed.
The PR #1 conflicts were resolved — `.gitattributes`, `data/manifest.json`,
`ml/manifest.py` now carry master's LF-normalised hashing; the merged data tree
was re-manifested (`snapshot_id 59d936cad6bacd07`); `LICENSE` is master's plain
MIT while `NOTICE` keeps the accurate NonCommercial data notice (and the test
asserting that warning follows it to NOTICE); `bun.lock` keeps the branch's
Next 16.5.3; `playwright.config.ts` carries both the auth dev-open and the
higher test write budget. Then `tools/demo_check.py` was fixed for the H-09 gate
(RX-079 + peptic_ulcer for contraindication; RX-009 + age_under_12 now refused).
Result: PR #1 head `9ddc5c2` is **`MERGEABLE`/`CLEAN`**, CI run `52104855337`
is **success** (all jobs). The PR itself has NOT been merged. HEAD is now
`9ddc5c2` + the doc commit that added this addendum.

---

## 8. CI state

Run `51954880270` on PR #1 (head `de10679`) is **failure** in three jobs:
`api (python)` — ruff I001; `web (next.js)` — documented-count step
(`dataset.snapshot` mismatch); `web e2e (playwright)` — `POST /api/seed` fails,
cascading across browser journeys. The local branch has advanced 6 commits
since that head; the branch has not been pushed, so CI has not run on `091ee5c`.
The local ruff check is clean, which suggests the ruff item is resolved on
`091ee5c`; the data-snapshot/CRLF conflict and the e2e seed failure are not yet
addressed.

---

## 9. What this baseline does NOT claim

No clinical validation. No regulatory approval. No customers, interviews or
revenue. No audit of authentication beyond confirming it is present. No claim
that the branch is mergeable. No claim that any dataset may be used
commercially — the licensing gate says the opposite.
