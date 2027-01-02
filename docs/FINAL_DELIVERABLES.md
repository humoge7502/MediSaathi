# FINAL DELIVERABLES — the factual report the mandate requires (section 16)

**Document ID:** GOV-FINAL-001
**Date:** 2026-12-31
**Branch:** `claude/medisaathi-global-platform` · **HEAD:** `1a0a774` (pushed) · **PR:** #1 open, not merged
**Release decision:** **NOT READY FOR EXTERNAL PILOT** (evidence in §G)

> Scope: everything a session can implement, verify and document without inventing
> a human decision. Nothing here claims clinical validation, regulatory approval,
> a dataset licence, a customer or revenue. Tracker:
> `docs/MASTER_EXECUTION_TRACKER.md`; gate evidence: `docs/RELEASE_GATE.md`;
> human items: `docs/HUMAN_REQUIRED_DECISIONS.md`.

## A. Repository state

- **Branch:** `claude/medisaathi-global-platform`, pushed to the fork; **PR #1** open, `MERGEABLE` / `CLEAN`, **not merged**.
- **Commit:** `1a0a774` (earlier programme commits include `8470f2d`, `45e8f9a`, `4bbd04f`, `6389321`, `022e57d`, `5552735`, `f420011`, `2078401`, `a64a36a`, `07181c4`, `3735f97`, `fe0b84f`, `270a97f`).
- **CI:** run `53158480669` **success** on `1a0a774` — 6/6 jobs: `secret scan`, `api (python)`, `web (next.js)`, `web e2e (playwright)`, `container tier (compose build + smoke)`, `dependency review`.
- **Open issues:** none listed at the time of this report (`gh issue list` empty). Open PRs: #1 only.
- **Working tree:** every file this programme changed is committed. A **parallel session's uncommitted lane** is present and was never staged here: `apps/web/Dockerfile`, `apps/web/prisma/schema.prisma` (caregiver-code fields), `apps/web/scripts/db-push.mjs`, `src/app/api/family/route.ts`, `src/app/api/family/revoke/route.ts`, `src/lib/join-code.ts`, `tests/audit-attribution.test.ts`, `tests/family.test.ts`; untracked `apps/web/scripts/migrate-caregiver-codes.mjs`, `apps/web/tests/caregiver-code-migration.test.ts`.

**Changes implemented across the programme (themes):**

1. **Clinical rule governance** — rule registry (23 families / 17,300 rules, every rule `draft`, T6 = 0), dataset licensing quarantine and approval gates, evidence provenance (`ml/manifest.py`), strata register with LF-normalised hashing, data-room index gate.
2. **Security and privacy** — server-side authorisation on every non-public route (now a release-gate check), rate limiting, safe errors, audit chain, security digest, retention read-only inventory, env/config reference gate, CODEOWNERS + Dependabot.
3. **Enterprise product architecture** — organisations, branches, staff invitations and settings, role model, patient registry (+ edit), consents register + card, care team, family/caregiver links, **medication reconciliation** (API + card), **medication history** (API + card), **follow-ups** (API + card + analytics), **approval receipts** per resolved review field, **caregiver notification outbox with a consent gate** (no delivery), **feature flags** (API + card), org analytics (+ follow-up status, reconciliation activity, reviewer workload, CSV), API version contract.
4. **Platform** — four additive Prisma migrations, feature flags, tenant isolation, backup/restore drill, compose deployment, observability endpoints.
5. **Release engineering** — one-command release gate composing six checks; static `migrations_safe` and `route_guards` gates; tracked-only test measurement; doc-count claims gates.

## B. Engineering

- **Architecture changes:** organisation-scoped access with organisation/branch assignment; capability map in `docs/ACCESS_CONTROL_MATRIX.md`; API version header `x-medisaathi-api-version: 1` and `GET /api/version`; deterministic engine unchanged (TS and Python safety planes still agree).
- **Security changes:** route guards and refusal narrowing on every non-public `/api/**` route (56 routes, gate-enforced); admin-only surfaces for staff, audit, flags, digest; audit events carry ids/status only (no names, never caregiver names); security digest for admins; safe error messages; rate limits per bucket.
- **Database changes (additive only, no destructive statement in any migration):**
  `20261231000000_init`, `20261231000001_reported_medication`, `20261231000002_approval_record`, `20261231000003_notification_outbox`; 34 models; every model has a `CREATE TABLE` (release-gate check `migrations_safe` PASS).
- **APIs implemented (new in this programme):** `/api/reconciliation` (+ `/remove`), `/api/patients/history`, `/api/approvals`, `/api/notifications` (GET/POST), `/api/follow-ups` (+ `/resolve`), `/api/consents`, `/api/org/analytics` (+ `/export`), `/api/feature-flags`, `/api/audit/security`, `/api/version`, `/api/onboarding`, `/api/org/settings`, `/api/org/branches`, `/api/staff/invitations`, `/api/staff/users`, `/api/patients` (PATCH) — all guarded, org-scoped, tested.
- **Frontend workflows:** Patients panel — registry/picker, profile edit, care team, consents card, **follow-ups card**, **medication reconciliation card**, **medication history card**; Review console — queue resolution, assignment, comments, escalation, routing; Team tab — invitations, staff, password reset, organisation settings, branches, **getting-started checklist**, **feature flags card**; Insights — organisation operations, adherence; Verify/Today/Reminder/Family/Copilot/Account panels.
- **Test results (last recorded):** API **687 passed**; web **906 tests / 67 files / 13 674 assertions**, 0 fail (CI number; a Windows worktree reports 13 675 — documented); cross-engine parity **164/164** (law v13); browser product + accessibility + WCAG 2.2 + theme **50/50**; e2e-auth 19/19 (last recorded); `ruff check` clean; `tsc`, `eslint`, `next build` clean.
- **Release gate:** `RELEASE GATE — NOT READY`; four engineering gates PASS (`data_manifest`, `rule_registry_derived`, `migrations_safe`, `route_guards`); the two human gates FAIL by design (`dataset_rights`, `rule_approval`).
- **Known limitations:** no email/SMS/push delivery (notification outbox only, never sent); no payment collection (billing foundation, provider disabled); retention = read-only inventory, no schedule/deletion; consent is enforced only by the notification outbox; no branch-scoped access; no patient delete; branch/patient assignment is organisational, not a security boundary; caregiver-code migration belongs to the parallel session and is uncommitted.

## C. Clinical and regulatory

- **Clinical blockers:** **HRD-10** (population-gate boundary and wording, hazard H-09 — control implemented, boundary not clinically approved), **HRD-12** (who may sign a clinical rule → T6 = 0), **HRD-03** (571 uncited contraindication rows), **HRD-11** (corpus-coverage disclosure wording), **HRD-18** (which role may perform which clinical action).
- **Data licensing blockers:** **HRD-01** Jan Aushadhi PMBJP, **HRD-02** DDInter (NonCommercial — makes the product unsellable), **HRD-04** dose-cap compilation, **HRD-05** WHO AWaRe (NC-SA), **HRD-06** CredibleMeds, **HRD-07** RxNorm/UMLS, **HRD-08** confusable-pair stratum, **HRD-09** copilot knowledge chunks — 7 of 8 datasets blocked.
- **Safety controls implemented:** 9-gate severity law; 12-gate context-alias law; population gate (paediatric/pregnancy/lactation/renal/hepatic refusals before any finding rule, with an adult-pass control); aggregate daily-dose cap with provenance; molecule-identity law; brand self-consistency gate; unit law; frequency composition; explainable verdicts citing sources; unreadable input → confirm queue, never a verdict; dose guardrail; confirm-queue resolution requires human confirmation; approval receipts.
- **Human approvals still required:** HRD-10, HRD-12, HRD-18, HRD-13, HRD-11, HRD-03.
- **Regulatory questions still open:** **HRD-13** India CDSCO classification under MDR-2017; **HRD-14** international classification (US/EU/UK/Singapore) — both assessment only.

## D. Business

- **Customer workflow supported:** clinic registration → branch → staff invitations → patient registration with consent → prescription verification → confirm-queue review by a clinician → confirmed medication records → reconciliation → follow-ups → analytics and secure CSV exports; caregiver/family view with join codes.
- **Pricing assumptions:** **none recorded** — HRD-16 open (price, plan structure, when payment collection may be switched on). No invented numbers.
- **Sales readiness:** not ready — no licence, no incorporation (HRD-15), no customer contract, no SLA, no delivery channel.
- **Pilot readiness:** **NOT READY FOR EXTERNAL PILOT**.
- **Revenue functionality:** billing foundation only (models, service, disabled provider, admin read route); no payment collection, no invoices, no revenue.
- **Missing commercial capabilities:** dataset licences (HRD-01..09), legal entity and IP ownership (HRD-15), pricing (HRD-16), equity (HRD-17), delivery infrastructure (email), off-host backups, monitoring, support commitments.

## E. Investor readiness

- **Documents created:** `docs/global-platform/COMPANY_BLUEPRINT.md`; nine business documents under `docs/business/` (`BUSINESS_MODEL.md`, `COMPETITIVE_ANALYSIS.md`, `CUSTOMER_DISCOVERY_PLAN.md`, `ENTERPRISE_SALES_PLAYBOOK.md`, `ICP_AND_BUYER_PERSONAS.md`, `INTERNATIONAL_GO_TO_MARKET.md`, `PARTNERSHIP_STRATEGY.md`, `PILOT_PROGRAMME.md`, `PRICING_HYPOTHESES.md`); nine fundraising documents under `docs/fundraising/` (`CAP_TABLE_SCENARIOS.md`, `DATA_ROOM_INDEX.md`, `DUE_DILIGENCE_FAQ.md`, `EXECUTIVE_SUMMARY.md`, `FIVE_YEAR_FINANCIAL_MODEL.md`, `FOUNDER_WEALTH_MODEL.md`, `INVESTOR_PITCH.md`, `INVESTOR_TARGETING.md`, `USE_OF_FUNDS.md`); all indexed and recounted by the data-room index gate.
- **Data-room gaps:** the index records **66 rows, 35 with a resolvable path, 31 ABSENT** (`tools/check_data_room_index.py` enforces the recount).
- **Funding-readiness gaps:** no incorporation (HRD-15), no cap table (HRD-17), no traction (no customers, no revenue), no regulatory classification (HRD-13), datasets unlicensed.
- **Cap-table assumptions:** only modelled scenarios in `docs/fundraising/CAP_TABLE_SCENARIOS.md` (marked `FINANCIAL SCENARIO` — **no company is incorporated, no shares exist, no round has closed**); actual equity, financing and dilution are unset (HRD-17).
- **Acquisition-readiness gaps:** same as funding-readiness plus no IP assignment (HRD-15), no customer contracts, no licensed data.

## F. Outstanding work

| ID | Unresolved issue | Priority | Risk | Required owner | Exact next action |
|---|---|---|---|---|---|
| HRD-15 | Incorporate; who owns the IP | P0 | Blocks HRD-01..09 in practice | Founder | Incorporate; record entity + IP owner in `docs/HUMAN_REQUIRED_DECISIONS.md` |
| HRD-02 | DDInter NonCommercial licence | P0 | Makes the product unsellable | Founder / counsel | Buy a commercial licence or replace the corpus |
| HRD-01 | Jan Aushadhi PMBJP commercial use | P0 | Brand names unusable commercially | Founder / counsel | Obtain written permission or drop the stratum |
| HRD-03 | 571 uncited contraindication rows | P1 | Unsupported clinical claim | Clinical reviewer | Cite each row or remove it |
| HRD-04..09 | Dose caps, AWaRe, CredibleMeds, RxNorm/UMLS, confusable pairs, copilot chunks | P1 | Legal exposure, blocks commercial path | Founder / counsel | Record licence decision per dataset |
| HRD-10 | Population-gate boundary and wording | P1 | The only hazard measured in patient harm | Clinician | Approve boundary + wording |
| HRD-12 | Who may sign a clinical rule | P1 | T6 = 0, no rule can be approved | Clinical governance | Name the signing authority and process |
| HRD-18 | Which role may do which clinical action | P1 | Authorisation policy unset | Founder / clinician | Approve the role-capability matrix |
| HRD-11 | Corpus-coverage disclosure wording | P2 | Overstated coverage | Clinician / founder | Approve the wording |
| HRD-13 / HRD-14 | India MDR-2017 classification; international classification | P1 / P4 | Regulatory status unknown | Regulatory counsel | Obtain a written classification opinion |
| HRD-16 / HRD-17 | Pricing and payment switch; equity and financing | P3 | No commercial terms | Founder | Decide and record; then enable a payment provider |
| UD-05 | Retention schedule and erasure workflow | P1 | Privacy obligation; erasure conflicts with the audit chain | Founder / counsel | Decide the schedule and the erasure policy |
| P11-3 | GitHub repository settings (branch protection, required checks, secret scanning, Dependabot alerts, private vuln reporting) | P2 | Governance settings not applied | Repository admin | Apply the settings in `docs/GITHUB_GOVERNANCE.md` (needs authorisation) |
| INFRA | Email delivery, cross-host rate limiter, off-host encrypted backups, monitoring stack | P2 | Pilot blockers | Infrastructure owner | Provision and record endpoints/secrets in `docs/ENVIRONMENT_REFERENCE.md` |
| Access | Branch-scoped access, consent enforcement policy | P2 | Assignment is a label, not a boundary | Founder / clinician | Decide the policy, then implement |
| Peer lane | Caregiver-code migration files uncommitted in the worktree | P2 | Parallel session owns it | Parallel session | Commit and test its own lane |

## G. Release decision

**NOT READY FOR EXTERNAL PILOT.**

Evidence: the release gate exits `NOT READY` with `dataset_rights` (7 blocked datasets; HRD-01..09 unresolved) and `rule_approval` (30 blocking items; HRD-01..08, HRD-12; T6 = 0) failing by design; there is no regulatory classification (HRD-13), no legal entity owning the IP (HRD-15), no licensing for the interaction corpus (HRD-02), no clinician-approved rule, no customer, no revenue, no email delivery, no off-host backup. Four engineering gates pass and all software tests pass — and, per the mandate, that is **not** a reason to choose a more advanced status.

The next status in the ladder, `READY FOR CONTROLLED WORKFLOW EVALUATION`, requires at minimum HRD-10 (approved population boundary) and HRD-12 (an approval authority) — neither exists.
