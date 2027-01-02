# Final Handover

**Report ID:** OPS-005
**Date:** 2026-12-26
**Branch:** `claude/medisaathi-global-platform`
**Status:** Documentation programme complete. **The platform is not production-ready for clinical use and the company does not exist.**

> **Read this first.** The most useful sentence in this repository is that a well-tested
> safety engine, a complete regulatory assessment and a five-year financial model do not
> constitute a company. What exists is a strong technical and clinical foundation plus the
> complete blueprint for the company that could be built on it. What does not exist is an
> incorporated entity, a licensed corpus, a regulatory classification, a clinical lead, a
> customer, or any revenue.

---

## 1. Original repository state

| Item | Value |
|---|---|
| Repository root | `C:\Users\shubh\Medisaathi` |
| Baseline commit | `e8ff206` |
| Default branch | `master` (protected) |
| Baseline test results | API 518 passing, web 550 passing, `tsc` exit 0 |
| Pre-existing uncommitted | Two unrelated test files (`apps/api/tests/test_sources_manifest.py`, `apps/web/tests/helpers/`) — preserved, fixtures later committed |

## 2. Working branch

`claude/medisaathi-global-platform` — created for this work; `master` never touched.

## 3. Commits added

| SHA | Subject |
|---|---|
| `571ba01` | feat(security): enforce authentication on every patient-data route (SEC-001) |
| `af58c03` | docs(regulatory): five-jurisdiction assessment, privacy matrix and QMS plan |
| `e9b2d1d` | docs(clinical): governance, risk file and safety engine specification |
| `2abe224` | docs(data): licensing register and catalogue adapter contract |
| `08fcf99` | docs(business): business model, pricing hypotheses, ICP and sales playbook |
| `d18793d` | docs(fundraising): financial model, founder wealth arithmetic and investor package |
| `a1c4626` | docs(company): governance, IP and hiring; clinical provenance policy |
| *(this commit)* | docs(global-platform): architecture, strategy and final handover |

## 4. Files created — 67 deliverables

| Directory | Count | Contents |
|---|---|---|
| `docs/clinical/` | 10 | Governance, intended use, risk file, four specs, validation plan, evidence register, incident mgmt, provenance policy |
| `docs/regulatory/` | 7 | India, US, UK, EU, Singapore assessments; privacy matrix; QMS plan |
| `docs/global-platform/` | 8 | Blueprint, product strategy, expansion, technical/security/privacy architecture, roadmap, interoperability |
| `docs/business/` | 9 | Model, personas, discovery, sales, pilots, pricing, partnerships, international GTM, competition |
| `docs/fundraising/` | 9 | Pitch, summary, funds, financial model, cap table, founder wealth, targeting, data room, DD FAQ |
| `docs/company/` | 6 | Incorporation, founder agreement, IP, governance charter, hiring, board |
| `docs/data/`, `docs/integrations/` | 2 | Licence register, catalogue adapters |
| `reports/global-platform/` | 10 | Audit, inventory, architecture assessment, five registers, research log, decisions, human actions, status, tests, this handover |

## 5. Files modified

| File | Change |
|---|---|
| `apps/web/src/lib/auth-gate.ts` | **New** — fail-closed guard, default-deny |
| `apps/web/src/app/api/auth/login/route.ts` | **New** — constant-work refusal |
| `apps/web/src/app/api/auth/logout/route.ts` | **New** — revoke before clearing cookie |
| `apps/web/src/app/api/status/route.ts` | **New** — patient-free liveness |
| 11 patient-data routes | Added `guard()` as first statement |
| 4 test files | Added missing `fixtures.ts` imports (latent defect) |

## 6. Features implemented

**One code change of substance: SEC-001, authentication enforcement.** Everything else
this session produced is documentation.

## 7. Existing features preserved

All. No feature removed, no test weakened or deleted, no prior report or evaluation
artefact touched.

## 8. Architecture changes

Authentication became a default-deny boundary enforced by a required argument pattern,
rather than an optional check each route remembered to perform. This is the same
structural idea as tenant isolation (`scopeFor(principal)`): **make the correct call the
only one that compiles.**

## 9. Security improvements

| Improvement | Effect |
|---|---|
| Default-deny authentication | A deployment that configures nothing gets a locked door |
| Fail-closed on error | A database error is not evidence of entitlement |
| Login enumeration resistance | Constant-work scrypt on unknown email |
| Revocation ordering | Row revoked before cookie cleared, so a stolen cookie cannot outlive logout |
| Patient-free liveness probe | Health checks no longer require patient scope |

**Closed 1 of 13 security findings; 4 are now closed in total, 9 remain open.**

## 10. Clinical safety improvements

**H-07** (unauthenticated access to patient data) moved from *Catastrophic / Frequent /
Unacceptable* to *Improbable* — the largest single risk reduction achieved in this
programme.

**Two hazards remain open and both carry direct patient risk:** H-09 (population gate)
and H-02 (coverage disclosure). Neither is a bug; both are the absence of a designed
behaviour awaiting a clinical decision.

## 11. Database changes

**None.** SQLite remains; the PostgreSQL migration is documented as a requirement in the
technical debt register and is not executed.

## 12. API documentation

No OpenAPI schema was generated. Endpoints are documented across
`TECHNICAL_ARCHITECTURE.md`, `INTEROPERABILITY_STRATEGY.md` and the route source. **A
machine-readable API contract does not exist** — a gap for the API tier.

## 13. Test commands executed

```powershell
# API
cd C:\Users\shubh\Medisaathi\apps\api
..\..\.venv\Scripts\python.exe -m pytest -q

# Web — bun is NOT on PATH; do not pipe, it masks the exit code
cd C:\Users\shubh\Medisaathi\apps\web
$env:PATH = "C:\Users\shubh\.bun\bin;" + $env:PATH
& "C:\Users\shubh\.bun\bin\bun.exe" test tests/ --timeout=60000 *> "$env:TEMP\bunout.txt"
Write-Output ("TRUE_EXIT=" + $LASTEXITCODE)

# Typecheck — project-local compiler
cd C:\Users\shubh\Medisaathi
node node_modules/typescript/bin/tsc --noEmit
```

## 14. Exact test results

| Suite | Result | Exit |
|---|---|---|
| API | **518 passed**, 1 warning, 25.59 s | **0** |
| Web | **550 pass, 0 fail**, 10,964 expect() calls, 29 files, 109.05 s | **0** |
| Typecheck | Clean | **0** |

**1,068 tests, all passing.** Detail: `TEST_RESULTS.md`.

## 15. Build results

Typecheck exits 0. No production build was executed; no deployment configuration exists
to build against.

## 16. Security scan results

**None performed.** No SAST, DAST, dependency scan, secret scan, container scan or
penetration test. **SEC-011 remains open.** The absence is recorded rather than implied.

## 17. Known vulnerabilities

| ID | Finding | Severity |
|---|---|---|
| SEC-005 | Per-process rate limiting — breaks under multi-instance | Medium |
| SEC-006 | Process-local metrics | Low |
| SEC-008 | No HSTS / transport enforcement in the application | Medium |
| SEC-009 | Audit log: no export, integrity chain, or read logging | **High** |
| SEC-010 | No secret management or key rotation | **High** |
| SEC-011 | No dependency vulnerability scanning | Medium |
| SEC-013 | Upload validation incomplete | Medium |
| SEC-007 | Caregiver join code has no issuance story | Medium |

**No critical vulnerability was introduced this session.**

## 18. Outstanding technical debt

Ranked in `IMPLEMENTATION_STATUS.md` §6. Headline items: no rule registry, no population
gate, no coverage disclosure, `country` not required on identity resolution, SQLite not
PostgreSQL, no encryption at rest, no CI release gates, no observability, no backups.

## 19. Clinical validation still required

**Everything.** Studies A (identity), B (screening), C (reconciliation) and D
(prospective) are designed in `VALIDATION_MASTER_PLAN.md` and **none has been run**. There
is no ethics approval, no independently annotated dataset, and no measured accuracy
figure. **0 of 38 registered claims are independently validated.**

## 20. Regulatory decisions still required

| Decision | Owner |
|---|---|
| Is the software a regulated device, and at what class? (per market) | Regulatory consultant |
| Which functions form the regulated set? | Clinical lead + regulatory |
| Is a QMS required, and to which standard? | Regulatory |

**All five jurisdiction assessments are `PROVISIONAL — SOURCES UNVERIFIED`** because live
retrieval failed during this session. No URL, version or access date was invented.

## 21. External data licences still required

| Dataset | Licence | Status |
|---|---|---|
| Interaction corpus (9,660 rows) | **CC BY-NC-SA 4.0** | **BLOCKS COMMERCIAL USE** |
| WHO AWaRe (67 antibiotics) | CC BY-NC-SA 3.0 IGO | **FORBIDDEN commercially** |
| QT prolongation (47 rows) | "needs production license" | **BLOCKED** |
| Brand catalogue (2,836 rows) | Mixed / unverified | **UNVERIFIED** |
| Contraindications (1,267 rows) | Mixed (openFDA + EMC SPC) | **MIXED** |
| Dose caps (305 rows) | Repo-authored | **CLEAR** |

**Of five datasets reaching a clinical decision, four are licence-encumbered.**

## 22. Deployment blockers

| Blocker | Why |
|---|---|
| Corpus licence | Cannot lawfully serve a paying customer |
| No encryption at rest | Cannot hold real patient data |
| No read-access logging | A breach could not be scoped |
| No retention or deletion workflow | Non-compliant in every assessed regime |
| No secret management | Credentials would be in environment variables |
| No backup or restore | No recoverability |
| SQLite | No enterprise multi-tenancy |
| No CI release gates | A failing clinical suite would not block a merge |
| No production deployment interlock | A green build would be sufficient to deploy |

## 23. Human approvals required

**24 actions, recorded in `HUMAN_ACTION_REGISTER.md`.** The critical path:

| # | Action | Qualification needed |
|---|---|---|
| H-02 | Incorporate the company | Company secretary / CA |
| H-01 | Resolve the corpus licence | Founder + counsel |
| H-03 | Obtain the regulatory classification | Regulatory consultant |
| H-04 | Appoint a clinical lead and pharmacist | Licensed clinician / pharmacist |
| H-05 | Set the population-gate boundary | Clinical lead |
| H-06 | Approve coverage disclosure wording | Clinical lead |

**Zero of the 24 were performed.** Each requires a credential, legal authority,
spending, or third-party contact that an agent may not exercise.

## 24. Investor package location

`docs/fundraising/` — pitch narrative, executive summary, use of funds, financial model,
cap table scenarios, founder wealth model, investor targeting, data room index, due
diligence FAQ. **No investor has been contacted; no investor has been verified.**

## 25. Financial model location

`docs/fundraising/FIVE_YEAR_FINANCIAL_MODEL.md` — three scenarios, every figure labelled
`FINANCIAL SCENARIO`. Base case: ₹33.7 crore revenue at year 5, break-even year 3,
₹2.1 crore cumulative capital required.

## 26. Commercial playbook location

`docs/business/` — nine documents covering model, personas, discovery, sales, pilots,
pricing, partnerships, international GTM and competition. **Zero customers, zero
interviews, zero quotes.**

## 27. Company blueprint location

`docs/global-platform/COMPANY_BLUEPRINT.md` — the index tying 67 documents together, with
the four existential requirements and the honest position assessment.

## 28. Acquisition-readiness package location

`docs/business/PARTNERSHIP_STRATEGY.md` §4–6 — buyer category map, rationale matrix,
dossiers and the M&A diligence checklist. **Diligence completeness ~20%. The company is
not acquirable today and no acquirer has been approached.**

## 29. Recommended next 30-day actions

Ordered by dependency, not by ease.

| # | Action | Why now |
|---|---|---|
| 1 | **Incorporate** (H-02) | Blocks every cheque, grant and contract; 4–8 weeks end to end |
| 2 | **Request corpus licence quotes** (H-01) | The dominant unknown in every financial model |
| 3 | **Engage a regulatory consultant** (H-03) | Determines what is being sold |
| 4 | **Engage a clinical lead fractionally** (H-04) | Unblocks rule signing at a fraction of full-time cost |
| 5 | **Ship the population gate** (Tier 1, item 1) | Closes H-09 mechanically; engineering can start now |
| 6 | **Ship the coverage disclosure** (Tier 1, item 2) | Closes H-02's residual risk |
| 7 | **Begin 29 discovery interviews** (H-15) | The strategy rests on an untested bet |
| 8 | **Make `country` required** (Tier 1, item 3) | Cheap now; expensive after adapters exist |

**Items 5–8 need no permission and no money.** They can start today, and they are the
only rows on this list an engineer can complete without a human decision.

## 30. Commands to review and open a pull request

```powershell
cd C:\Users\shubh\Medisaathi

# Review the full diff against the baseline
git log --oneline e8ff206..claude/medisaathi-global-platform
git diff --stat e8ff206..claude/medisaathi-global-platform

# Confirm master was never touched
git log --oneline master -1

# Push the branch (does not touch master)
git push -u origin claude/medisaathi-global-platform
```

Then open a pull request **into `master`** from `claude/medisaathi-global-platform`.

**No merge or push to `master` has been performed, and none should occur without the
repository's authorised review workflow and explicit human approval.**

---

## Final assessment

### What this programme achieved

1. **Closed the most severe security gap.** Unauthenticated access to patient data was a *Catastrophic / Frequent / Unacceptable* hazard. It is now closed and tested.
2. **Produced the complete blueprint.** 67 documents covering clinical governance, five regulatory jurisdictions, architecture, commercial strategy, financial modelling and corporate structure — each labelled with its evidence grade.
3. **Built a claims register that refuses to flatter.** 38 claims catalogued; 12 marked as having no supporting evidence, including every compliance and outcome claim.
4. **Identified the real blockers precisely.** Not "we need more features" but "the corpus is NonCommercial, nobody knows the device class, no clinician has signed a rule, and the company is not incorporated."
5. **Found defects by measurement rather than assumption.** An overstated row count (9,673 recorded vs 9,660 actual), Tier-5 templated rules presented as sourced evidence, a masked exit code that nearly became a false finding.

### What it did not achieve, and cannot

The mission asked for a globally credible healthcare company. What exists is the
**technical and clinical foundation** for one plus its **complete operating blueprint**.
The company itself requires four things no agent can do: incorporate, license, classify,
and hire a clinician.

### The sentence to carry forward

> Everything in this repository that says "not validated", "pending", "blocked" or
> "human action required" is the reason the rest of it can be trusted.
