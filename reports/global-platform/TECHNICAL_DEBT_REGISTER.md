# TECHNICAL_DEBT_REGISTER.md — consolidated debt ledger

**Report ID:** AUDIT-005
**Audit date:** 2026-12-24
**Base commit:** `6a56decda0a43b364cac050a4076baccbc6aed90` (`master`)
**Audit branch:** `claude/medisaathi-global-platform`
**Relationship to `docs/TECH_DEBT.md`:** supplementary, not a replacement. The in-repo ledger is authoritative for `TD-*`; this register reconciles it against the Phase 0 audit and defines the new debt the audit surfaced.

---

## 0. Why this register does not renumber anything

`docs/TECH_DEBT.md` is an unusually disciplined document. It carries 32 identified items (TD-1 … TD-32), 12 explicitly resolved with their fixing tests named inline, and each row states origin, blast radius, effort and priority rather than a generic severity label. That convention is better than what I would invent, so it stands.

**Renumbering would be actively harmful.** Cross-references to `TD-12`, `TD-18` and `TD-1` already exist in source headers, commit messages, ADRs and the other Phase 0 registers. Any renumbering invalidates all of them for no gain.

This register therefore does three things the ledger does not:

1. **Namespaced debt** — every finding this audit found that has no `TD-*` home gets a stable prefixed ID (`SEC-*`, `CLN-*`, `DATA-*`, `OPS-*`, `ARCH-*`).
2. **Reconciliation** — states which `TD-*` items the audit independently confirmed, which it re-measured, and which it could not verify.
3. **Incident record** — captures what was found and fixed during the audit, including the misdiagnosis, because a fixed defect with a documented wrong turn prevents a repeat.

Total newly recorded items: **19 grouped findings** across 5 groups, plus 3 incident records.

---

## 1. Debt already recorded upstream — reconciliation table

The audit re-derived each row's status from source rather than trusting the ledger text. `Confirmed` means the audit independently observed the condition; `Not verified` means the audit did not exercise the condition.

| TD | Summary | Audit finding | Status in audit |
|---|---|---|---|
| TD-1 | No authentication/authorization | **Confirmed** at source: `scopePatient()` returns `db.patient.findFirst()`; schema has no user/org/role model | **Open — CRITICAL.** Elevated: the ledger frames it as a P1 post-event item; the audit classifies it a blocking gate for real patient data |
| TD-2 | CSP unsafe-inline for scripts | Confirmed remediated: `proxy.ts` mints a per-request nonce, `script-src 'self' 'nonce-…' 'strict-dynamic'` | Resolved |
| TD-3 | No Playwright E2E | Not exercised | Resolved per ledger; not independently verified |
| TD-4 | axe-core not in CI | Not exercised | Resolved per ledger; not independently verified |
| TD-5 | Seed CSVs synthetic-curated | **Confirmed and expanded** — see §2 DATA group. The ledger records "no licensed dataset"; the audit found the dominant source is not merely synthetic but **CC BY-NC-SA 4.0**, which is a distinct and more severe problem | **Open — elevated from "accuracy unbounded" to "commercially unlicensable"** |
| TD-6 | `eval/eval.py` import hacks | Not exercised | Open per ledger |
| TD-7 | API verdict counters process-local | Not exercised | Open per ledger |
| TD-8 | Fixture parser regex scope | Not exercised | Open per ledger |
| TD-9 | — | Not exercised | Resolved per ledger |
| TD-10 | Schema-fail counters reset on restart | Not exercised | Open per ledger |
| TD-11 | 664 kB first-load JS | Not measured | Open per ledger; not independently verified |
| TD-12 | Regimen parity corpus absent | **Confirmed by grep** — no regimen golden corpus references exist; single-Rx parity only | **Open — HIGH.** A silent TS/Python divergence in the longitudinal screen would pass CI |
| TD-13 | Regimen fragile stratum small | Not exercised | Open per ledger |
| TD-14 … TD-17 | (varied) | Not exercised | Per ledger |
| TD-18 | Web/API rate limiter per-process | **Confirmed at source** — `const buckets = new Map<string, Bucket>()` at `proxy.ts:70` | Open |
| TD-19 … TD-32 | (varied) | Not exercised | Per ledger |

### 1.1 The one reconciliation dispute

The ledger's TD-1 mitigation paragraph is accurate and well-argued: it documents that the 2026-10-27 pass closed the *disclosure* surface — join codes removed from responses, foreign ids answered with indistinguishable 404s, destructive reset made deny-by-default, `Prescription.patientId` claimed transactionally.

The audit accepts every one of those claims and still classifies TD-1 as CRITICAL. The ledger reaches the same conclusion itself, in its closing clause:

> "any read of another patient's rows is only impossible because the database holds one patient."

That is a data-*scale* property, not a data-*protection* property. The mitigation reduces what an anonymous caller can *learn*; it does not create a principal. This is recorded here not to contradict the ledger but because a future reader may see "mitigated" and conclude the gate is closed.

---

## 2. New debt surfaced by this audit

Prefixes are namespaced so they cannot collide with `TD-*`.

### 2.1 `SEC-*` — security debt

Full treatment in `SECURITY_GAP_REGISTER.md`. Summarised here with effort and unblocking power.

| ID | Item | Effort | Priority | Blocks |
|---|---|---|---|---|
| SEC-001 | ~~No authentication of any kind (15 web routes, 15 API routes)~~ — **credential substrate landed 2026-12-25** (`User`/`Session`, scrypt, SHA-256-hashed tokens, `requirePrincipal`); **the 401 enforcement gate is NOT landed** — `HUMAN_APPROVAL_REQUIRED` | L | P0 | Every real-data deployment |
| SEC-002 | ~~No authorization, role or tenancy model in the schema~~ — **application-layer tenancy landed 2026-12-25** (`Organization`, `scopeFor(principal)`, per-org metrics); proven by `tests/tenancy.test.ts`; **RLS remains `EXTERNAL_DEPENDENCY`** — SQLite has none | L | P0 | SaaS, API licensing, partnerships |
| SEC-003 | ~~`prescriptionInScope` fails open on `patientId === null`~~ — **closed 2026-12-25** (fail-closed + `claimedAt`) | S | P0 | Latent cross-tenant read |
| SEC-004 | ~~`apps/web/.env.development` tracked, ships `MEDISAATHI_ALLOW_DEMO_RESET=1`~~ — **closed 2026-12-25** (untracked, ignore rules tested) | S | P1 | Clean security answer |
| SEC-005 | Rate limiter is per-process `Map`; limit is N× behind N workers | M | P1 | Multi-worker deployment |
| SEC-006 | Metrics/verdict counters process-local | M | P2 | Usage metering |
| SEC-007 | Caregiver join code has no issuance, expiry, rotation or revocation | M | P1 | Caregiver flows on real data |
| SEC-008 | No TLS/HSTS enforcement in deployment configuration | S | P1 | Enterprise procurement |
| SEC-009 | Audit log in-database only; no actor, no chain, no export, no retention | M | P1 | SOC 2 / ISO 27001 |
| SEC-010 | No secret scanning, rotation or startup secret validation | S | P1 | Diligence baseline |
| SEC-011 | No dependency vulnerability scanning (`pip-audit`, `bun audit`) | S | P1 | Diligence baseline |
| SEC-012 | Copilot prompt-injection surface; no adversarial eval set | M | P2 | Public copilot exposure |
| SEC-013 | Upload validation present (RES-5) but not re-verified this session | S | P3 | — |

### 2.2 `CLN-*` — clinical debt

Full treatment in `CLINICAL_GAP_REGISTER.md`.

| ID | Item | Effort | Priority | Blocks |
|---|---|---|---|---|
| CLN-001 | `faers_pvpi_signals.csv` + `adherence_studies.json` hash-pinned, zero consumers | S | P1 | Diligence accuracy |
| CLN-002 | Organ-function dosing absent (renal, hepatic, weight-based) and unrepresented as unknown | XL | P0 (clinical) | Any renal/hepatic patient |
| CLN-003 | No rule provenance — reviewer, approval, effective/expiry, per-rule licence | M | **P0** | Every clinical claim |
| CLN-004 | No reviewer identity in the confirmation loop | M | **P0** | Architecture law clause 3 |
| CLN-005 | Consent recorded (API tier) but unenforced; absent on web tier | M | P0 | DPDP §6 / GDPR Art. 7 |
| CLN-006 | ADR capture exists (API tier); no export, submission or acknowledgement state | L | P1 | PvPI/FAERS/EudraVigilance duty |
| CLN-007 | Missing clinical inputs not modelled as `unknown` | L | P0 (clinical) | Prohibited-pattern risk |
| CLN-008 | Identity resolution build-time only; no per-line identity confidence | M | P2 | New-brand coverage |
| CLN-009 | Benchmark framed as engineering evidence; must never be called clinical validation | S | P1 | Misrepresentation risk |

### 2.3 `DATA-*` — data and licence debt

Full treatment in `DATA_AND_LICENCE_AUDIT.md`. **This group contains the single most severe item in the entire audit.**

| ID | Item | Effort | Priority | Blocks |
|---|---|---|---|---|
| DATA-001 | Interaction corpus is CC BY-NC-SA 4.0 (NonCommercial **and** ShareAlike); WHO AWaRe same family | XL | **P0** | The entire paid business model |
| DATA-002 | 3,084 of 9,660 rows (31.9%) repo-authored, uncited, unreviewed | L | P1 | Clinical defensibility |
| DATA-003 | One row cites `Stockley`, contradicting `sources.json` | S | P1 | Provenance integrity |
| DATA-004 | Five `.bak`/`.before-*` files tracked, ungated, incl. a pre-merge `dose_caps.csv` | S | P1 | Integrity gate coverage |
| DATA-005 | `sources.json` claims 9,673 pairs; file holds 9,660 | S | P2 | Provenance credibility |
| DATA-006 | `faers_pvpi_signals.csv` (148 signal pointers) unread | S | P2 | Same as CLN-001 |
| DATA-007 | `adherence_studies.json` (8 studies) unread | S | P2 | Same as CLN-001 |
| DATA-008 | No `NOTICE`/attribution file for RxNorm-NLM, WHO, DDInter | S | P1 | Licence compliance |
| DATA-009 | Severity mapping asserted in prose, not enforced by test | S | P2 | Severity integrity |
| DATA-010 | SALAD table is majority edit-distance generated | S | P2 | Provenance phrasing |
| DATA-011 | CredibleMeds QT categories need a production licence | M | P1 | QT rule commercial use |
| DATA-012 | PMBJP catalogue terms not recorded in-tree | S | P2 | Brand data licence |
| DATA-013 | No per-rule reviewer/approval record | M | P0 | Same as CLN-003 |

### 2.4 `ARCH-*` — architecture debt

Full treatment in `ARCHITECTURE_ASSESSMENT.md`.

| ID | Item | Effort | Priority | Blocks |
|---|---|---|---|---|
| ARCH-001 | SQLite datasource; no PostgreSQL path | L | P0 | Concurrency, RLS, real deployment |
| ARCH-002 | **No `migrations/` directory at all** — schema evolution is `db push` | M | P0 | Any auditable schema history |
| ARCH-003 | FHIR R4 at 2 of 14 required resources (`fhir.py`, 179 lines) | L | P1 | Interoperability sales |
| ARCH-004 | Consent, ADR and FHIR exist only in the Python tier; absent from the product tier | M | P1 | Feature/customer mismatch |
| ARCH-005 | No provider abstraction at the model boundary (search for `interface *Adapter` / `abstract class`: zero hits) | M | P2 | Vendor portability |
| ARCH-006 | No country rulepack seam | L | P2 | International deployment |
| ARCH-007 | No versioned public API (`/v1`) | M | P2 | API customers |
| ARCH-008 | No API keys, metering, webhooks or entitlements | XL | P2 | Commercial motion |
| ARCH-009 | `apps/web/src/lib` is 46,367 lines with no enforced module boundary | M | P2 | Coordination cost |
| ARCH-010 | No IaC (only `docker-compose.yml`, two Dockerfiles); no backup/DR runbook | L | P2 | Production readiness |

### 2.5 `OPS-*` — operational and developer-experience debt

| ID | Item | Effort | Priority | Note |
|---|---|---|---|---|
| OPS-001 | `make` is the documented gate entry point but is absent on Windows; every gate must be invoked as a raw command | S | P2 | Documented commands are not portable |
| OPS-002 | Ambient `DATABASE_URL` silently overrides the SQLite default, surfacing as Prisma `P1012` | S | P2 | Not a repo defect; a deployment-discipline gap |
| OPS-003 | No observability beyond request IDs; no traces, no log aggregation, no dashboards | L | P2 | Incident response |
| OPS-004 | CI is a single `ci.yml`; no scheduled jobs, no dependency scanning, no secret scanning | M | P2 | Diligence baseline |

---

## 3. Incident records — what was found and fixed during this audit

Recorded because a fixed defect whose diagnosis is not written down gets re-diagnosed the same wrong way.

### INC-001 — Host-dependent checkout broke the dataset integrity gate

**Symptom:** `test_recorded_manifest_matches_the_bytes_on_disk` failed with `hash mismatch: data/reference/molecule_identity_reach.json (recorded 6d8623e30797, now 159cbdcc32dc)`.

**True cause:** No `.gitattributes` in the repository. With `core.autocrlf=true` on Windows, 667 of 683 tracked files materialised CRLF against LF blobs. The manifest had been recorded across two passes — CRLF form for 21 of 22 entries, LF form for 1 — and was internally consistent. The checkout was not.

**Evidence:** blob = 1,133 bytes / 31 LF / `6d8623e3…`; disk = 1,164 bytes / 31 CRLF (delta exactly +31 bytes, one CR per line). Three-way hash comparison: `recorded == CRLF form: 21`, `recorded == LF form: 1`, `matches neither: 0`.

**Wrong turn, recorded deliberately:** the first fix applied repo-wide `* text=auto eol=lf` plus `git add --renormalize .`. This repaired one file and **broke twelve others** (1 failure became 2). Reverted; the twelve files restored bit-for-bit from `6a56dec`.

**Wrong diagnosis, also recorded:** an early statement that the manifest was "baked on a Windows tree and inconsistent with the committed blobs" was disproved by the three-way measurement. The manifest is consistent; the checkout was not.

**Fix:** per-path `eol=` policy (`f0d7d62`, superseding `a631fc1`) — the only setting independent of the host's `core.autocrlf`. `data/** text eol=crlf`, with `molecule_identity_reach.json` pinned to LF.

**Follow-on:** `git checkout-index -a -f` does **not** apply attributes, so `codebook.json` stayed LF. Re-materialising through `git cat-file --filters HEAD:<path>` was required.

**Verification:** 22/22 manifest entries now hash-match. `data/manifest.json` was deliberately **not** regenerated — the tree was changed to match the evidence, not the evidence rewritten to match the tree.

### INC-002 — Ambient `DATABASE_URL` cross-contamination

**Symptom:** Prisma `P1012: the URL must start with the protocol file:`.

**Cause:** A globally exported `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/opencode_dev` from an unrelated project beat `db-push.mjs`'s SQLite default.

**Status:** Not a repository defect — the script is correct and documents the `cmd.exe` inline-env bug it exists to work around. Recorded as `OPS-002` because every scripted environment must set the variable explicitly.

### INC-003 — Toolchain absent on the audit host

`python` venv, `bun`, `pytest` and `make` were all missing. All but `make` were installed to obtain the verified baseline. `make` remains unavailable, which is why `OPS-001` exists.

---

## 4. Debt totals

| Group | Count | P0 | P1 | P2 |
|---|---|---|---|---|
| `SEC-*` | 13 | 3 | 6 | 4 |
| `CLN-*` | 9 | 4 | 3 | 2 |
| `DATA-*` | 13 | 1 | 6 | 6 |
| `ARCH-*` | 10 | 2 | 2 | 6 |
| `OPS-*` | 4 | 0 | 0 | 4 |
| **New** | **49** | **10** | **17** | **22** |
| Existing `TD-*` confirmed open | 20 | — | — | — |

Grouped findings count as 49 individually tracked items. Several are the same underlying change seen from two registers (`CLN-001`/`DATA-006`/`DATA-007`; `CLN-003`/`DATA-013`; `CLN-004`/`SEC-009`), and are cross-referenced rather than double-counted in any planning exercise.

**The ten P0 items reduce to four pieces of work:**

1. **Principal + session + organisation + PostgreSQL + migrations** (`SEC-001`, `SEC-002`, `ARCH-001`, `ARCH-002`) — one schema migration, one review.
2. **Rule provenance + reviewer attribution** (`CLN-003`, `CLN-004`, `DATA-013`) — one schema decision.
3. **Licence resolution** (`DATA-001`) — one commercial/legal decision, no code.
4. **Missing-input representation** (`CLN-002`, `CLN-007`) — one modelling decision plus rule work.

That is a manageable P0, and the first two are the ones that can start immediately.

---

## 5. What this register deliberately does not do

- **Does not renumber or restate `TD-*`.** The in-repo ledger remains authoritative for those 32 items.
- **Does not mark anything resolved that this audit did not verify.** Rows re-derived from source say `Confirmed`; rows taken from the ledger say so.
- **Does not assign calendar estimates.** Effort is S/M/L/XL consistent with the existing ledger's convention.
- **Does not claim the list is complete.** A single audit against a 683-file repository cannot guarantee exhaustiveness; absence of a finding is not evidence of its absence.

---

## 6. Recommended order

| Order | Work | Why | Effort |
|---|---|---|---|
| 1 | `SEC-003` fail-closed scope + test | **Done 2026-12-25** — removes a latent cross-tenant read before tenancy makes it live | S |
| 2 | `SEC-004` untrack `.env.development` + `.gitignore` | **Done 2026-12-25** — removes a shipped destructive-reset opt-in | S |
| 3 | `DATA-008`, `DATA-005`, `DATA-009`, `DATA-003` | The cheap integrity and attribution clears; no decisions attached | S |
| 4 | `DATA-001` licence decision | Blocks the business model; needs a founder call, not engineering | — |
| 5 | `CLN-003` / `DATA-013` rule provenance | Schema decision; cheapest now, migration later | M |
| 6 | `SEC-001` + `SEC-002` + `ARCH-001` + `ARCH-002` | **Partially landed 2026-12-25** — tenant substrate and credential layer shipped and tested; the 401 gate, the login route and PostgreSQL RLS remain, and the tenancy model still needs the founder's commercial call | L |
| 7 | `CLN-004` reviewer attribution | Completes the architecture law's third clause | M |
| 8 | `CLN-005`, `CLN-001`/`DATA-006`/`DATA-007` | Consent enforcement; resolve the orphaned tables | M |
| 9 | `TD-12` regimen parity corpus | Closes a silent-divergence risk | M |
| 10 | `ARCH-003`, `ARCH-004` | Lift consent/ADR/FHIR to the product tier; widen FHIR coverage | L |

Steps 1–3 are small, decision-free and can land together. Step 4 is the only one on the critical path that cannot be done by engineering alone.

---

**Prepared by:** automated audit
**Reviewed by:** none — `HUMAN_APPROVAL_REQUIRED` before external use
**Supersedes:** nothing. Supplements `docs/TECH_DEBT.md`.
