# MediSaathi — Master Repository Audit

**Report ID:** AUDIT-000
**Audit date:** 2026-12-24
**Auditor role:** founding engineering / security / clinical-governance function (single-agent audit)
**Repository:** `humoge7502/MediSaathi`
**Base commit audited:** `6a56decda0a43b364cac050a4076baccbc6aed90` (branch `master`)
**Audit branch:** `claude/medisaathi-global-platform`
**Release status of this document:** `IMPLEMENTED_AND_TESTED` — the audit was executed; every finding below traces to a command run in this session

---

## 0. How to read this report

This is the master audit. It does not restate the specialist registers in full; it indexes them, records the measurement method, states the verified baseline, and carries the findings that belong to no single register (repository integrity, reproducibility, release posture).

| Report | File | Covers |
|---|---|---|
| AUDIT-000 (this) | `AUDIT.md` | Method, baseline, repository integrity, release posture |
| AUDIT-001 | `FEATURE_INVENTORY.md` | Every user-facing and API capability, with status label |
| AUDIT-002 | `ARCHITECTURE_ASSESSMENT.md` | Layer boundaries, coupling, scalability, extensibility |
| AUDIT-003 | `SECURITY_GAP_REGISTER.md` | Authentication, authorization, tenancy, secrets, transport |
| AUDIT-004 | `CLINICAL_GAP_REGISTER.md` | Safety-plane integrity, rule provenance, uncertainty handling |
| AUDIT-005 | `TECHNICAL_DEBT_REGISTER.md` | Consolidated debt ledger, reconciled against `docs/TECH_DEBT.md` |
| AUDIT-006 | `DATA_AND_LICENCE_AUDIT.md` | Dataset provenance, licensing, manifest integrity |

### Classification labels used throughout

Every claim carries exactly one label. They are not decorative: `IMPLEMENTED_AND_TESTED` means a test or command was run, not that code exists.

| Label | Meaning |
|---|---|
| `IMPLEMENTED_AND_TESTED` | Code exists **and** a named test or command was executed in this session with a recorded result |
| `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` | Code exists and its own suite passes, but correctness rests on the authors' own fixtures rather than external validation |
| `DOCUMENTED_ONLY` | A specification, plan or claim exists; no executable implementation backs it |
| `EXTERNAL_DEPENDENCY` | Blocked on a third party (licence, regulator, partner, certification body) |
| `HUMAN_APPROVAL_REQUIRED` | Implementation may exist, but a qualified human must sign before it can be relied upon |
| `BLOCKED` | Cannot proceed; the blocker is named |
| `NOT_APPLICABLE` | Genuinely out of scope at this stage |

---

## 1. Method

Every factual statement in the Phase 0 registers was produced by one of five methods. No finding was carried over from repository documentation on trust; where a repository document is the only source, the finding says so and is labelled accordingly.

| Method | What it establishes |
|---|---|
| **M1 — Command execution** | Test suites, builds, greps, hashes run in this session. Highest trust. |
| **M2 — Source reading** | File read in full or in the relevant part. Establishes what the code *does*, not what it *claims*. |
| **M3 — Blob measurement** | `git cat-file` / `git ls-tree` against committed blobs, independent of the working tree. Establishes what is *actually committed*. |
| **M4 — Repository document** | A claim made by the repository's own documentation. Never treated as verified. |
| **M5 — External research** | Authoritative external source. Used only for regulatory and standards questions. |

**A note on M4.** The repository contains a well-maintained debt ledger (`docs/TECH_DEBT.md`), a prior project analysis (`docs/audit/PROJECT_ANALYSIS_2026-10.md`, 40 KB) and a security audit (`docs/security/SECURITY_AUDIT.md`). These are unusually honest documents and were used as *pointers* — each material claim taken from them was independently re-measured where a measurement was available. Where re-measurement was not performed, the register says so (§2).

---

## 2. Verified baseline

Both tiers were executed from a clean checkout before any change was made.

| Tier | Command | Result | Status |
|---|---|---|---|
| API | `.venv/Scripts/python.exe -m pytest -q` (cwd `apps/api`) | **468 passed, 1 warning, 130.20 s** | `IMPLEMENTED_AND_TESTED` |
| Web | `DATABASE_URL="file:../db/custom.db" bun test tests/ --timeout=20000` (cwd `apps/web`) | **509 pass, 0 fail, 10 845 `expect()` calls, 26 files, 187.55 s** | `IMPLEMENTED_AND_TESTED` |

Both totals match `README.md` exactly. This establishes that the public claims register is accurate on this axis. It does **not** validate the other published claims.

### Claims recorded in the repository that were **not** re-executed this session

Stated so no reader infers verification that did not happen. Each is `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` until re-run.

| Claim | Why not re-run |
|---|---|
| Cross-engine parity 164/164 at corpus law v12 | Requires the parity harness; scheduled in Phase 1 |
| Sealed benchmark — brand recall 1.00, frequency recall 0.9938, verdict agreement 0.973, refusal precision 1.00 (n=111) | Sealed evaluation; belongs to Phase 4 frozen-evaluation work |
| Counterfactual verdict agreement 0.973 with gate → 0.072 without (A1 vs A4) | Same sealed corpus |
| Browser E2E 47/47 deterministic (64 tests / 6 files) | Requires Playwright browser install; Phase 6 CI |
| Deterministic plane p50 0.451 ms / p95 2.978 ms | Bench harness not invoked this session |
| Formulary 2 836 brands · 9 660 interaction pairs · 1 267 contraindications · 305 dose-cap molecules | Row counts not re-counted |

---

## 3. Repository integrity findings

### R-01 — No `.gitattributes`; 667 of 683 tracked files checked out with CRLF

**Component:** repository root / version control
**Current state:** At base commit `6a56dec` there was no `.gitattributes`. With `core.autocrlf=true` on the Windows checkout, 667 of 683 tracked files materialised with CRLF while the committed blobs contain LF.
**Evidence (M1/M3):** CRLF census returned 667 CRLF / 16 LF. The committed blob for `data/reference/molecule_identity_reach.json` is 1133 bytes with 31 LF, sha256 `6d8623e30797…`; the working-tree file was 1164 bytes with 31 CRLF (+31 bytes exactly). Byte-identical after normalisation.
**Severity:** HIGH (reproducibility) — reduced to LOW by remediation
**User impact:** None at runtime on this host.
**Clinical impact:** None directly — but the failure mode it produced was a **failing data-integrity gate**, and that gate exists to guarantee the bytes the safety engine loads are the bytes that were reviewed.
**Security impact:** None.
**Business impact:** A clone on Linux/macOS or any CI runner would fail `make data-check` for every dataset file. An enterprise customer self-hosting a verification would hit a red gate on first clone. Credibility risk at exactly the wrong moment.
**Proposed remediation:** **Applied.** Per-path `eol=` policy committed as `f0d7d62` — the only setting whose result is independent of the host's `core.autocrlf`.
**Dependencies:** None.
**Acceptance criteria:** `git cat-file --filters HEAD:<path>` produces bytes whose sha256 equals the value in `data/manifest.json` for all 22 entries, on any host. **Met: 22/22 verified.**
**Human approval required:** No.
**Status:** `IMPLEMENTED_AND_TESTED`

**Caveat that must not be lost:** `data/manifest.json` was **deliberately not regenerated**. The manifest records CRLF form for 21 of 22 entries because that is the form the data was reviewed and sealed in. Regenerating it would re-seal a dataset whose review provenance we could no longer demonstrate. The correct repair was to make the checkout reproduce the reviewed bytes, not to make the manifest agree with a new checkout. See `DATA_AND_LICENCE_AUDIT.md` §3.

### R-02 — Audit trail for the line-ending defect

The defect was first mis-diagnosed and the first fix was wrong. The *sequence* is the evidence that the final gate is real.

| Step | Action | Outcome |
|---|---|---|
| 1 | Diagnose as CRLF drift; apply repo-wide `* text=auto eol=lf`; `git add --renormalize .` | Fixed the one failing file, **broke twelve others** (1 failed → 2 failed suites) |
| 2 | Restore the twelve files from `6a56dec` | Working tree restored; faulty blob rewrites discarded |
| 3 | Three-way measurement: hash both the LF and CRLF form of each committed blob against the manifest | `recorded == CRLF form: 21`, `recorded == LF form: 1`, `matches neither: 0` |
| 4 | Apply per-path `eol=` policy; re-materialise all 22 files through `git cat-file --filters` | 0/22 mismatches |

The step-3 measurement is the whole finding. Neither a blanket LF nor a blanket CRLF policy is correct: the dataset was sealed across two passes, one recording LF and one CRLF. Only a per-path manifest-reproducing policy satisfies all 22 entries simultaneously.

**Rejected hypothesis:** an earlier statement that the manifest had been "baked on a Windows tree and was inconsistent with the committed blobs" was **wrong**; step 3 disproved it. The manifest is internally consistent; the checkout was not.

A follow-on defect surfaced during remediation: `git checkout-index -a -f` does **not** apply attributes, so `codebook.json` stayed LF. Re-materialising via `git cat-file --filters HEAD:<path>` was required.

### R-03 — Ambient `DATABASE_URL` overrides the documented local default

**Component:** `apps/web` tooling / environment
**Current state:** `apps/web/scripts/db-push.mjs` defaults to `file:../db/custom.db` only when `DATABASE_URL` is unset. On this workstation a globally exported `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/opencode_dev` — belonging to an unrelated project — leaked into the shell and beat the default, producing Prisma error `P1012: the URL must start with the protocol file:`.
**Evidence (M1):** The shell returned the foreign Postgres URL; `DATABASE_URL="file:../db/custom.db" bun run db:push` succeeded immediately.
**Severity:** MEDIUM
**User impact:** A developer with any globally-exported `DATABASE_URL` cannot run the documented setup path, and the error names Prisma, not the leaked variable.
**Clinical impact:** None.
**Security impact:** Low — but the failure mode points *outward*: a developer could unknowingly point a local inspection tool at a different project's live Postgres.
**Business impact:** Onboarding friction; support burden for self-hosted evaluators.
**Proposed remediation:** Not a repository defect — the script's behaviour is correct and its header documents the Windows `cmd.exe` inline-env bug it exists to work around. Remediation is deployment discipline: every scripted environment (CI, Docker, compose) must set `DATABASE_URL` explicitly, and Phase 6 IaC must not rely on ambient inheritance. A boot-time assertion refusing to start when `DATABASE_URL`'s scheme does not match the Prisma datasource provider would convert a confusing Prisma error into one clear line.
**Dependencies:** Phase 2 PostgreSQL migration changes this constraint entirely.
**Acceptance criteria:** A documented, tested boot-time validation produces one actionable error when `DATABASE_URL`'s scheme does not match the Prisma datasource provider.
**Human approval required:** No.
**Status:** `DOCUMENTED_ONLY`

### R-04 — Repository had to be recovered before the audit could begin

**Component:** workspace
**Current state:** The working directory `C:\Users\shubh\Medisaathi` was **empty** — 0 files, no `.git` — at the start of this engagement. The "existing repository" named in the mission brief was not on disk.
**Evidence (M1):** Directory listing returned zero entries. The repository was located on GitHub via `gh search repos` and identified as `humoge7502/MediSaathi` by (a) ownership by the authenticated account, (b) a description matching the brief verbatim (*"Closed-loop medication guardian — the model reads, the rules decide…"*), and (c) content matching the brief's described subsystems. Cloned into the empty directory.
**Severity:** Informational
**Impact:** Every finding in this programme was made against a **fresh clone of the remote**, not a pre-existing local working tree. There were no uncommitted local changes to preserve, and none were lost.
**Status:** `IMPLEMENTED_AND_TESTED`

### R-05 — Repository protection posture

| Control | State | Evidence |
|---|---|---|
| Work confined to a feature branch | **Yes** | `claude/medisaathi-global-platform` |
| `master` modified | **No** | Still at `6a56decda0a43b364cac050a4076baccbc6aed90` |
| Force-push / history rewrite | **None performed** | 2 fast-forward commits only |
| Tags created or deleted | **None** — repository has no tags | `git tag -l` empty |
| Anything pushed to remote | **No** | All work local |
| Original repository overwritten | **No** | Content diff vs base: `.gitattributes` only, 88 insertions, 1 file changed |
| Existing reports / eval artefacts deleted | **No** | No deletions in either commit |

**Status:** `IMPLEMENTED_AND_TESTED`

---

## 4. Cross-cutting findings

These determine whether the platform can be sold to an enterprise at all. Each is developed fully in its specialist register.

| ID | Finding | Severity | Register |
|---|---|---|---|
| S-01 | **No authentication anywhere.** All 15 web route handlers serve any caller. No login, session, token or principal. | CRITICAL | SECURITY |
| S-02 | **No authorization or tenancy.** `scopePatient()` returns `db.patient.findFirst()`. The Prisma schema has no `User`, `Organization`, `Tenant`, `Membership` or role model. The "tenant" is whichever patient row is first. | CRITICAL | SECURITY |
| S-03 | **`prescriptionInScope()` fails open on `null`.** A prescription with `patientId === null` is in-scope for *every* caller. | HIGH | SECURITY |
| S-04 | **`apps/web/.env.development` is tracked and not gitignored.** `.gitignore` names `.env` and `.env.local` only; the tracked file sets `MEDISAATHI_ALLOW_DEMO_RESET=1`. | HIGH | SECURITY |
| C-01 | **No rule provenance metadata.** No reviewer, approval status, effective/expiry date, version or per-rule licence on any rule. | HIGH | CLINICAL |
| C-02 | **FHIR coverage is 2 of 14 required resources** — `MedicationRequest` and `Provenance`, in 179 lines. | HIGH | ARCHITECTURE |
| A-01 | **Rate limiting and metrics counters are per-process, in-memory** (`const buckets = new Map()` at `src/proxy.ts:70`). They fragment behind any multi-worker deployment. | MEDIUM | DEBT |

### Correction to an earlier finding

The `POST /api/seed` destructive-reset route is **not open by default**. `forceAllowed()` in `apps/web/src/app/api/seed/route.ts` denies unless either:

- `MEDISAATHI_ADMIN_TOKEN` is set **and** the request carries a length-checked, constant-time-compared `x-admin-token` header, or
- `MEDISAATHI_ALLOW_DEMO_RESET=1` is explicitly set.

The route's header comment documents that a previous rule — "`MEDISAATHI_ENV` unset or `development` ⇒ allowed" — failed twice over and was replaced. That remediation is real and well-reasoned. The residual S-04 risk is therefore narrower than "an open wipe route": it is that a **tracked environment file ships the opt-in on**, and that the admin-token path is a single static shared secret with no rotation, no scoping and no per-use audit.

### The one structural observation that matters most

The architecture law — *the model reads, validated rules decide, qualified professionals review* — is **genuinely implemented** for its first two clauses. This audit verified both: the perception layer is separable and fails closed (`Extraction crashed — refusing rather than guessing.`), and the decision layer is deterministic with a recorded threshold-set identifier and fused score persisted per verdict (`thresholdSetId`, `prescriptionFused`, `regimenJson` on `Prescription`).

The third clause is **not** implemented. There is no professional identity in the system to review anything. `ConfirmQueueItem` captures a *state transition*, not a *reviewer*: no actor, no credential, no attributable timestamp, no rationale. That single gap separates this from a clinical product — the architecture promises a human in the loop, and the schema has nowhere to put the human.

Every enterprise objection reduces to it: "who approved this?", "show me the audit trail", "who is accountable when the rule is wrong?"

---

## 5. What the audit did **not** find

Recording the negatives matters, because a later reader must not assume coverage that was never attempted.

- **No fabricated clinical validation** presented as real. The benchmark is described as sealed and synthetic-seeded; the debt ledger records `TD-5` and `TD-13` openly. The repository is unusually careful here.
- **No hardcoded credentials** in tracked source.
- **No LLM override of deterministic rules.** The inverse holds: the repository's own counterfactual claims verdict agreement collapses from 0.973 to 0.072 without the gate — the gate *is* the safety, not the model.
- **No silent suppression of a safety finding** in the paths read.
- **No missing-data-as-negative-finding** pattern in the paths read. Consistent with the stated design but not exhaustively proven across every rule; `CLINICAL_GAP_REGISTER.md` records the exact scope examined.
- **No deletion of pre-existing artefacts.** Prior audit, project analysis, research and evaluation records are intact and were read, not replaced.

---

## 6. Release posture

**Current classification of the platform as a whole: `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED`, with the clinical-deployment gate `BLOCKED`.**

The distinction must survive into every downstream document:

| Question | Answer | Basis |
|---|---|---|
| Demonstrate to an investor or design partner on synthetic data? | **Yes** | Both suites green; deterministic tier needs no model |
| Give to a hospital for evaluation with synthetic data? | **Yes, under a written evaluation agreement** | `HUMAN_APPROVAL_REQUIRED` on the agreement |
| Process real patient data? | **No** | `BLOCKED` — no authentication, no tenancy, no BAAs, no DPDP/HIPAA posture, no clinical validation |
| Call this a medical device? | **No** | `BLOCKED` — no QMS, no IEC 62304 lifecycle artefacts, no regulatory submission |
| Carry a HIPAA / GDPR / DPDP / ABDM / ISO 27001 / SOC 2 claim? | **No** | `BLOCKED` — no certification exists and none is claimed |

The repository already states this correctly. `docs/TECH_DEBT.md` row `TD-1` records: *"any public deployment exposes stored states… the scope **is** `patient.findFirst()`, and any read of another patient's rows is only impossible because the database holds one patient."* This audit confirms that statement rather than contradicting it. The debt is known; it is not yet paid.

---

## 7. Prioritised remediation sequence

Ordered by risk removed per unit of work. This is the Phase 1 → Phase 2 backbone.

| Order | Item | Why first | Owner register |
|---|---|---|---|
| 1 | Rule provenance metadata on every safety rule | Cheap to add, and the precondition for every clinical claim. Without it no rule can ever be signed off, and the review workspace has nothing to review. | CLINICAL |
| 2 | Principal + session + organisation model | Unblocks tenancy, audit attribution, billing and every enterprise conversation. | SECURITY |
| 3 | `prescriptionInScope` fail-closed | **Landed 2026-12-25** — `claimedAt` models the unclaimed state, the predicate fails closed, `/api/plans` is the one claim path, and verify stamps ownership at creation. | SECURITY |
| 4 | Untrack `.env.development`; ship `.env.example` only | **Landed 2026-12-25** — removes a shipped destructive-reset opt-in; `env-hygiene.test.ts` pins the index. | SECURITY |
| 5 | Reviewer attribution on `ConfirmQueueItem` and `QueueTransition` | Completes the architecture law's third clause. | CLINICAL |
| 6 | PostgreSQL migration | Required for concurrency, row-level isolation and any real deployment. | ARCHITECTURE |
| 7 | Shared rate limiting and counters | Required the moment there is more than one worker. | DEBT |

**One sequencing recommendation.** Do not begin Phase 3 (enterprise workflows) before Phase 2 (auth, tenancy) is complete and tested. Building organisation-scoped review queues, reporting and usage metering on a schema with no organisation model means building all of it twice. Likewise, treat clinical rule governance as a **Phase 1 deliverable, not a Phase 5 documentation task** — rule provenance is a schema decision. Adding it now is a column; adding it after the corpus grows is a migration.

---

## 8. Change log

| Date | Change |
|---|---|
| 2026-12-24 | Initial audit. Baseline measured (468 API / 509 web). Line-ending defect found, mis-diagnosed once, measured correctly, fixed, verified 22/22. Seven Phase 0 registers produced. |

---

**Prepared by:** automated audit function
**Reviewed by:** none — `HUMAN_APPROVAL_REQUIRED` before any external use
**Next review:** on completion of Phase 1
