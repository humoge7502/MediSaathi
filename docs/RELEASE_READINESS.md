# RELEASE_READINESS.md — the release decision and the evidence for it

**Document ID:** GOV-REL-001
**Version:** 1.1
**Date:** 2026-12-27 (updated 2026-12-30)
**Baseline:** `docs/EXECUTION_BASELINE.md`

---

## The decision (choose exactly one of the mandate's four)

# NOT READY FOR EXTERNAL PILOT

This is the lowest of the four statuses and it is the correct one. The section
below states the evidence for choosing it rather than a stronger status, and
what would have to change to move up.

---

## Why not a stronger status

The four possible statuses are ordered. To choose a stronger one, every
requirement of the lower ones must be met first.

| Requirement to be "READY FOR CONTROLLED WORKFLOW EVALUATION" | State |
|---|---|
| No patient-data function depends on unlicensed data | **Fails** — 7 of 8 clinical datasets are blocked for commercial use; even a *controlled evaluation* would need the data rights settled or a non-commercial arrangement with a clear legal basis (HRD-01..09) |
| The clinical boundary of the product is approved by a qualified clinician | **Fails** — the H-09 population gate exists, but its boundary and wording are an engineering default, not approved (HRD-10) |
| A qualified clinical reviewer is appointed | **Fails** — no clinical lead exists (HRD-12); T6 (clinician-approved rules) = 0 |
| Regulatory position is documented for the intended market | **Fails** — preparation assessment only; the CDSCO MDSW guidance text was primary-source verified on 2026-12-28, but there is still no classification or approval (HRD-13) |
| Unapproved clinical rules are not enabled in a way that implies approval | **Partly** — the gate and provenance records are honest, but no rule is clinician-approved and the UI still presents deterministic verdicts with disclaimers |
| No data-protection decision left unmade | **Fails** — consent/retention decisions open (HRD-09-adjacent, privacy decisions) |
| Branch is mergeable and CI is green | **Passes** — PR #1 `MERGEABLE`/`CLEAN`, CI run `52104855337` success on head `9ddc5c2` (merged master in; not force-pushed; PR not merged). This removes a release-engineering blocker but changes nothing in the clinical/legal columns above |

None of these is a software-quality problem. **All the software gates pass**
(API 642, web 832 / 53 files / 12 838 assertions, parity 164/164, eval gate,
claims, lint, typecheck) — and the decision is still the lowest status, because
passing tests is not the same as a lawful, clinically-governed product.

---

## What evidence supports the lowest status — and what has genuinely improved

| Area | State, measured |
|---|---|
| Patient safety (H-09) | The population gate refuses declared/stored out-of-population verdicts in **both** tiers before any finding rule. Since 2026-12-30 the web verify/plan routes apply stored patient age/contexts (browser toggles additive only), re-screen legacy pass records and suppress regimen sub-verdicts. **Boundary and wording not clinically approved (HRD-10); missing/undeclared inputs and broader completeness gaps remain open** |
| Data licensing | A machine-readable approval manifest and an enforcing gate exist; a commercial build fails with 7 violations by design, so the restriction cannot be forgotten. **The licences themselves are unresolved** |
| Evidence provenance | Six tiers defined; interaction corpus 9,656/9,660 DDInter-derived; 571 of 1,267 contraindication rules carry no citation. **T6 = 0** |
| Security | SEC-001 authentication enforcement and tenant isolation tests exist; a read-only security review found no unconditional authentication bypass. Legacy NULL-owner prescription adoption is fixed (P3-15/F-32; unattributed rows remain quarantined). Caregiver codes are now 26-symbol (~129-bit), bearer-header-only and per-code throttled, with legacy short links retired (P3-16/F-33). Cookie-authenticated mutations require same-origin Origin or Fetch-Metadata evidence while cookie-less clients remain allowed (P3-17/F-34). Per-organisation audit hash chains added 2026-12-30 (no external anchor). **No full Phase Three audit yet** |
| Engineering gates | API 642, web 832 / 53 files / 12 838 assertions, parity 164/164 v13, selftest 18/18, eval gate passed, claims gates OK, ruff/tsc/eslint clean. **One reproducible run of the full API suite after the flake fix**; web suite re-run 2026-12-30 |
| Commercial | Zero customers, zero interviews, zero revenue recorded. No price approved. Billing foundation exists (models/service/disabled provider/admin read route; `docs/BILLING_FOUNDATIONS.md`) but **payment collection is disabled**, no plan or price is seeded, no plan-limit enforcement is wired into product routes and there is no billing UI |
| Regulatory | Preparation assessment; CDSCO MDSW guidance text primary-source verified 2026-12-28 (assessment §2.1); no classification, no approval |
| Investment | Preparation documents only; no cap table, no raise |

---

## The minimum path to the next status

To move to **READY FOR CONTROLLED WORKFLOW EVALUATION**, in order:

1. **HRD-15** — incorporate and assign IP (a licence and a contract need a legal person).
2. **HRD-02 / HRD-01 / HRD-05 / HRD-04 / HRD-06** — settle the data rights or
   restrict the build to licensed/non-commercial data with a documented basis.
3. **HRD-10 / HRD-12** — appoint a clinical lead, approve the population boundary
   and the disclosure wording, and define rule approval.
4. **HRD-11 / HRD-03** — attribute or retire the 571 uncited contraindication rules;
   approve the coverage-disclosure wording.
5. **HRD-13** — obtain the India regulatory classification.
6. **Merge gate** — **DONE 2026-12-27**: master merged in (LF dataset hashing,
   licence detection resolved; not force-pushed), PR #1 `MERGEABLE`/`CLEAN`,
   CI run `52104855337` **success** on head `9ddc5c2`. The PR has **not** been
   merged — that is an explicit human/repo-owner action.
7. **Phase Three** — complete the security audit (session, authorisation,
   uploads, LLM injection) and backup/restore.

**Not a prerequisite, and explicitly not a claim:** a green test suite does not
move this decision, a polished repository does not move it, and no document
created here constitutes an approval.

---

## What may be done today

- Local evaluation, development, teaching, and demonstration under the
  NonCommercial terms that apply to most of the data — with attribution and
  `NOTICE` intact.
- Controlled workflow evaluation with real clinicians **only if the data-rights
  and clinical-governance decisions above are made**, which they are not.

## What must not be done today

- Any external pilot, any commercial deployment, any statement of clinical
  validation or regulatory approval, any claim the data asset is owned.

---

## Change log

| Date | Change |
|---|---|
| 2026-12-27 | Initial decision. Status: NOT READY FOR EXTERNAL PILOT. Selected because every higher status requires data rights and clinical approval that do not exist, despite all software gates passing. |
| 2026-12-28 | Re-measured after atomic dose-action and caregiver code-resolution fixes: web 699 / 39 files / 11 589 assertions; API 600. Decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Re-measured after the opt-in shared web rate limiter: web 710 / 41 files / 11 886 assertions; API 600; standalone HTTP smoke passed. Decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Re-measured after password change/admin-issued reset: web 720 / 42 files / 11 964 assertions; API 600; auth-enforced HTTP e2e 16 passed. Decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Added password-management UI (`/login`, `/reset/[token]`, workspace Account tab, Team Password reset section); auth-enforced e2e 18 passed, affected main browser suites 43 passed. Unit suite 720 / 42 / 11 981 assertions (+17 writer-law assertions); release decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Added admin audit read/export and AI-failure read APIs; unit suite 726 / 43 files / 12 025 assertions; auth e2e extended in place. Release decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Added revocable caregiver links (`revokedAt`, `/api/family/revoke`, Family panel Revoke, fail-closed code checks); unit suite 729 / 43 files / 12 046 assertions. Release decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Team panel now shows read-only Audit activity and AI failure log sections (last 20); Team + WCAG e2e 17 passed; unit suite unchanged at 729 / 43 files / 12 046 assertions. Release decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Added multi-patient registry and active-patient selection (`/api/patients`, `/api/patients/select`, Patients tab, active-patient cookie re-verified in scopeFor); unit suite 733 / 44 files / 12 097 assertions; auth e2e passed. CI then exposed a strict-mode locator collision in the new patient e2e assertion; see the follow-up row. Release decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Verified the CDSCO Medical Device Software guidance primary source (official PDF + Public Notices listing dated 2026-Jul-21; image-only circular F. No. MED-16028/2/2025-eoffice dated 21 JUL 2026, OCR-read; SHA-256 in assessment §2.1 and research log §7). Updated India assessment, pointers, R-3/F-16/P4-4 and readiness gaps. No classification or approval; release decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Fixed the patient e2e registry-row locator (strict-mode collision exposed by CI runs 52292717505 and 52303119430); typecheck/lint pass; the 43-test product/WCAG/theme rerun passed 42/43 with the landing-page test timing out under unrelated host load and passing in isolation. Release decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Required explicit `MEDISAATHI_AI_MODEL` pin on all web chat calls (copilot, extraction, eval judge) with fail-closed unset/invalid handling; eval judge now honours the egress kill switch; tests +4/28 → web 737 / 45 files / 12 125 assertions. Release decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Threat T14 cost gate: `POST /api/evals` is an authenticated `admin` capability that refuses before reading the body; `GET` remains the public labelled case list. Audit attribution added; new `evals-gate.test.ts` 8 tests / 17 assertions; full web 745 / 46 files / 12 142 assertions. Release decision unchanged — NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Threat T6 login throttle: `POST /api/auth/login` gets its own proxy bucket and budget (`MEDISAATHI_RATE_LOGIN` default 10 per 60 s; window configurable), separate from generic write/read limits; counts all attempts, not an account lockout. Env/compose/docs/e2e harness updated; new proxy tests. Web 747 / 46 files / 12 152 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-28 | Failed-login audit event (T15): invalid `POST /api/auth/login` attempts write `auth.login_failed` audit rows with normalized email capped at 254 chars, actorId null, organizationId only when the account exists, and no password/token. Existing auth e2e test extended in place (18/18 local); web unit suite unchanged 747 / 46 files / 12 152 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Organisation operations UI on Insights (P5-3): read-only aggregate KPI cards, follow-up workload and verdict counts backed by existing `/api/analytics/org`; loading/unavailable states; product e2e 17/17 and WCAG/theme 26/26 passed locally. Web suite 747 tests / 46 files / 12 154 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Staff lifecycle management (role change + deactivation): additive `User.disabledAt`; admin routes and Team Staff members UI; role changes/deactivation revoke sessions; disabled accounts refused at login/session lookup/createSession and excluded from queue reviewers; self + last-active-owner guards. New staff-management tests 8/80; auth e2e 18 extended; product 17/17, Team 1/1, WCAG/theme 26/26. Web suite 755 / 47 files / 12 236 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Active-session management (T5): `GET /api/account/sessions` and `POST /api/account/sessions/revoke`; a user can list their own live sessions and revoke one other or all other sessions while the current stays alive; raw-cookie verification, current-target 409, foreign/missing 404, no token material returned, attributed audit actions; Account tab Active sessions UI with skeleton loading. New `session-management.test.ts` 4 tests / 34 assertions; auth e2e 18 extended; product/WCAG/theme 43 passed. Web suite 759 / 48 files / 12 272 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Organisation name setting (P5-7): admin-only `GET/POST /api/org/settings`; authenticated update with trim/1-120/control-char validation; organisation from principal; audit old/new name; Team tab form disabled when `canManage:false`. New `org-settings.test.ts` 4 tests / 35 assertions; auth e2e 18 extended; Team 1/1, product 17/17, WCAG+theme 26/26 (two checks rerun individually after timeout). Web suite 763 / 49 files / 12 308 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Read-only Billing overview in Team (P9-2) backed by existing admin `GET /api/billing/overview`: payment-collection disabled status, subscription, plan with price/limits "not configured" when null, usage totals, invoices and support cases; skeleton loading and unavailable state; no payment or plan/subscription creation controls. Team e2e asserts heading + payment collection disabled (1/1); WCAG/theme 26/26. Web suite 763 / 49 files / 12 311 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Pharmacist queue escalation flag (P5-2/P5-8): additive `escalatedAt`, `escalatedById` (`QueueEscalator`) and `escalationReason`; `POST /api/queue/escalate` (`clinical_write`) flags/clears pending items with 1-1000-char reason, same scope/anti-oracle 404, resolved 409; audit without reason text; `GET /api/queue` fields and Review console controls; flag only, no state/verdict/assignment/plan-block change. New 5 escalation tests (file 28/141); review-workflow e2e 1/1; WCAG/theme 26/26. Web suite 768 / 49 files / 12 362 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Escalated-open review workload in organisation analytics (P5-3): `review.escalatedOpen` counts pending queue rows with an escalation flag, org-scoped and excluding resolved rows with retained flags; Insights Open reviews subtext shows assigned and escalated counts; count-only aggregate (no reasons/staff/patient identifiers). `org-analytics.test.ts` 9 / 50 assertions; product e2e 17/17; WCAG/theme 26/26. Web suite 769 / 49 files / 12 366 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | CI web test reliability (RES-67): added `--isolate=global` to the `apps/web` test script and `tools/check_claims.py` so each test file gets a fresh global/module registry and its own temp SQLite Prisma client; reproduced the missing-`DATABASE_URL` failure locally with the environment unset and verified the full suite with the environment unset at 769 / 49 files / 12 364 assertions. No app code change. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Organisation analytics CSV export (P5-3): `orgAnalyticsCsv` + guarded `GET /api/analytics/org/export?days=N` (`read`, org scope, day clamp) returns an aggregate `text/csv` attachment with `no-store`/`nosniff`; sections meta/review/prescriptions/followUp; RFC-4180 quoting and formula-prefix neutralisation; no patient/staff/reason data; Insights Download CSV link. 3 new tests (file 12/69); product 17/17; WCAG/theme 26/26 (dark multi-panel scan rerun individually after host-load timeout). Web suite 772 / 49 files / 12 383 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Admin-only reviewer workload (P5-3): `getReviewerWorkload` + guarded `GET /api/analytics/reviewers?days=N` (`admin`, org scope, days clamp) returns `unassignedOpen` and per-clinical_write reviewer `assignedOpen`/`resolvedInWindow` with a disabled flag; no patient rows or review reasons; Team tab Reviewer workload panel; auth e2e viewer/caregiver/clinician 403 + owner 200; 15 tests / 85 assertions; Team e2e + axe passed; WCAG/theme 26/26. Web suite 775 / 49 files / 12 401 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Resolved review records (P5-2): read-only `GET /api/queue/resolved` (`read`, served-patient scope) returns terminal queue decisions joined to confirmed/rejected transitions (resolvedAt, actor/actorId, same-org actorRole, note, resolved brand); transition-less terminal rows omitted, no staff email; Review console Resolved reviews region with skeleton/failure/empty states, refreshed after resolution; product e2e asserts the region. 3 new tests (queue-review 31/152); browser 44/44. Web suite 778 / 49 files / 12 413 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Per-reviewer turnaround in admin reviewer workload (P5-3): `getReviewerWorkload` rows now include `turnaround { samples, medianMs, meanMs, p90Ms }` from matched in-window confirmed/rejected transitions under the existing turnaround law; Team workload table adds Median turnaround; Team e2e seeds a temporary clinician and asserts table/column/row; 1 new test (file 16/87); Team 1/1, WCAG/theme 26/26 (dark multi-panel axe scan rerun individually after host-load timeout). Web suite 779 / 49 files / 12 415 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-29 | Audit export provenance (P3/P5-3): `GET /api/audit/export` writes `audit.exported` `{limit, actionFilter, count, truncated}` with org/actor; `GET /api/analytics/org/export` writes `analytics.org_exported` `{windowDays, format: "csv"}` with org/actor; no patient data, audit failures never block; Team Audit activity adds `Download audit export` link. Extended existing audit-query/org-analytics tests (6/47, 16/90); Team e2e 1/1; WCAG/theme 26/26. Web suite 779 / 49 files / 12 421 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Reviewer-workload CSV export (P5-3): admin-only `GET /api/analytics/reviewers/export?days=N` returns tidy `section,metric,key,value` CSV with meta rows and reviewer/turnaround rows, formula neutralisation, no patient data; writes `analytics.reviewer_workload_exported` audit event with org/actor/windowDays/format; Team panel adds Download reviewer CSV link; 2 new tests (file 18/106); auth e2e 18/18 (route 403/200); Team 1/1; WCAG/theme 26/26. Web suite 781 / 49 files / 12 437 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Organisation branch registry foundation (P5-1/P5-9): additive `Branch` model (org FK cascade, unique org+name); admin-only `GET/POST/PATCH /api/org/branches` with authenticated writes, validation, duplicate 409, foreign/missing 404, audit `org.branch_created`/`org.branch_renamed`; Team tab Branches list/create form. No staff/patient assignment, branch-scoped access, per-branch analytics or delete. 4 new tests (org-settings 8/75); auth e2e 18/18; Team e2e 1/1; WCAG/theme 26/26. Web suite 785 / 49 files / 12 478 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Clinical rule registry (P2-7): `data/rule_registry.json` — 23 families (7 corpus, 16 code), 17,300 stable per-rule ids, workflow + rule_provenance fields per family, counts/splits/hashes derived from the shipped corpora; human-owned approval overlay `data/rule_approvals.json` empty (T6 = 0, HRD-12); `tools/rule_registry.py`, `tools/build_rule_registry.py --check`, `tools/check_rule_registry.py` (structural PASS, commercial **FAIL**: 23 unapproved families, 7 uncleared datasets); 34 tests (API 600 → 634); `docs/CLINICAL_RULE_REGISTRY.md`. Engine does not yet consume `approval_state` at runtime. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Per-organisation audit hash chain (P3-14): additive `AuditLog` chain fields and `AuditChainHead`; central `audit()` helper appends SHA-256 links per organisation with bounded retry; admin-only `GET /api/audit/verify` returns structural findings only; legacy rows stay unhashed and readable. 8 tests / 86 assertions (`audit-chain.test.ts`); full web 793 / 50 files / 12 564 assertions. Limit: a full database admin can rewrite chain and head; no external anchor, scheduled verification or alerting; audit append remains best-effort under database failure. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | One-command release gate (Phase Seven, P7-6): `tools/release_gate.py` composes the commercial dataset gate (7 blocked datasets, HRD-01..06/08), the commercial rule-registry gate (23 unapproved families, T6 = 0, HRD-12), `data/manifest.json` verification and rule-registry staleness into one verdict with blocking decision refs (`--json`, `make release-gate`). Today **NOT READY**; the two engineering gates pass. 8 tests (API 634 → 642); `docs/RELEASE_GATE.md`. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Staff and patient branch assignment (P5-1/P5-10): additive nullable `User.branchId` / `Patient.branchId` + `Branch` relations; admin-only own-org `assignStaffToBranch` / `assignPatientToBranch` with single-404 anti-oracle, null unassign, idempotent no-op, ids-only audit; `listOrgBranches` staff/patient counts; `listOrgStaff` branch fields; routes `POST /api/org/branches/staff` and `/api/org/branches/patients`; Team tab branch counts + per-staff branch select; 6 tests / 60 assertions (`org-branch-assignment.test.ts`), staff directory shape assertion updated, auth e2e extended; web 807 / 52 files / 12 670 assertions. No branch-scoped access or per-branch analytics. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Staff and patient branch assignment (P5-1/P5-10): additive nullable `User.branchId` / `Patient.branchId` + `Branch` relations; admin-only own-org `assignStaffToBranch` / `assignPatientToBranch` with single-404 anti-oracle, null unassign, idempotent no-op, ids-only audit; `listOrgBranches` staff/patient counts; `listOrgStaff` branch fields; routes `POST /api/org/branches/staff` and `/api/org/branches/patients`; Team tab branch counts + per-staff branch select; 6 tests / 60 assertions (`org-branch-assignment.test.ts`), staff directory shape assertion updated, auth e2e extended. No branch-scoped access or per-branch analytics. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | H-09 stored patient context enforcement (P2-13): stored patient contexts plus age-derived existing paediatric gate bands are merged with additive visit declarations in the web verify route and persisted; plan start re-screens legacy `pass` records and returns 409 on a refused screen; a refused base verdict suppresses the regimen sub-verdict; `verify.run` audit metadata records `populationReason`. 8 new tests / 45 assertions; affected suites 100/100; full web 807 / 52 files / 12 670 assertions; API 642 passed. Boundary/wording remain HRD-10; missing-input findings logged HUMAN_REVIEW_REQUIRED (P2-14). Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Escalated review case list (P5-11): `listEscalatedQueueRecords` (read, served-patient scope, pending escalated rows newest first, limit 1..50 default 25, same-org escalator role, no staff email, resolved rows excluded, read-only); route `GET /api/queue/escalated`; Review console Escalated reviews section; 3 tests (queue-review 34 tests / 167 assertions; web 810 / 52 files / 12 693 assertions). No senior-reviewer routing or notifications. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Block implicit legacy prescription adoption (P3-15): `prescriptionClaimable` now permits only claim-stamp repair on a row already naming the caller's patient; a NULL-owner legacy row is never claimable by any scope. `/api/plans` removed the NULL-owner adoption branch; the repair transaction matches only `id` + `patientId=patient.id` + `claimedAt=null` and stamps only `claimedAt`. Tests cover served/foreign/arbitrary scopes, the same 404 as missing and no ownership/plan write; focused ownership/tenancy/api/limits 69/69 (209 assertions); full web 810 / 52 files / 12 693 assertions; API 642. Existing unclaimed rows remain quarantined; no relocation tool is built. Caregiver join-code (P3-16) and missing-Origin CSRF (P3-17) remain open. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Per-branch operational analytics (P5-12): `getBranchAnalytics` splits patients, open/escalated reviews, resolved-in-window and transition-derived turnaround by `Patient.branchId`, with an unassigned bucket for no-branch and foreign-branch anomaly rows; route `GET /api/analytics/branches`; Insights **Branch operations** card; 5 tests / 42 assertions (`branch-analytics.test.ts`); web 820 / 53 files / 12 760 assertions. No per-branch CSV or branch-scoped access. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Caregiver bearer join-code hardening (P3-16): codes are now 26-symbol rejection-sampled CSPRNG tokens (128.9 bits) with fixed 6-character hints; `GET /api/family` accepts the code only in `Authorization: Bearer` and refuses `?code` with 400; the proxy adds a per-code 20/60 s sliding budget keyed by SHA-256 of the valid-format token on top of the per-client read limit; legacy six-symbol codes are rejected and hidden (rows retained; caregivers must be re-linked). Focused family/API/proxy/status 83/83 (579 assertions); full web 820 / 53 files / 12 760 assertions; API 642; focused caregiver browser journey passed. No hard lockout; same-host limiter only; code plaintext at rest. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Organisation-scoped patient profile edit (P5-13): `updatePatient` (clinical roles, own-org only, single 404 for foreign/missing, same validation as create, empty patch 400, identical-values no-op, audit `patient.updated` with field names only), `PATCH /api/patients`; 4 tests added (patients.test.ts 8 tests / 89 assertions); web 824 / 53 files / 12 807 assertions. Edit is API-only; no patient delete or consent records. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | Per-branch analytics CSV export (P5-14): `branchAnalyticsCsv` (four-column CSV with meta/branch/unassigned rows, RFC-4180 quoting, formula-prefix neutralisation), `GET /api/analytics/branches/export` (`read`, `text/csv`, attachment filename, no-store/nosniff, audit `analytics.branch_exported`), **Download branch CSV** link in the Insights Branch operations card; 2 tests added (branch-analytics 7 tests / 59 assertions); web 832 / 53 files / 12 838 assertions. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
| 2026-12-30 | CSRF hardening for cookie-authenticated mutations (P3-17): `cookieMutationAllowed` in `src/proxy.ts` requires a matching `Origin` or `Sec-Fetch-Site: same-origin|none` for any mutation carrying the session cookie; cross-site/same-site and missing-metadata cookie mutations return 403 before the handler; cookie-less non-browser calls (public login etc.) remain allowed. `SESSION_COOKIE` shared from a Prisma-free module; the auth HTTP fixture adds explicit same-origin Origin via Playwright config. Six proxy tests, proxy/auth-gate 63/63 and auth HTTP/browser 18/18 pass; full web 832 / 53 files / 12 838 assertions. No separate CSRF-token path; non-browser cookie clients must send Origin. Release decision unchanged - NOT READY FOR EXTERNAL PILOT. |
