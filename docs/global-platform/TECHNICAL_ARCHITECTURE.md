# Technical Architecture

**Document ID:** GP-001
**Version:** 1.0
**Status:** `IMPLEMENTED_AND_TESTED` for the described components; each claim cross-references a test
**Date:** 2026-12-26

> **What this document is.** A description of the architecture *as built*, verified
> against source, with the gaps named. It supersedes nothing — the detailed layer
> analysis remains in `reports/global-platform/ARCHITECTURE_ASSESSMENT.md`. This
> document is the platform-level view an engineer or a technical diligence reviewer
> reads first.

---

## 1. The architectural law

> **The model reads. Validated rules decide. Qualified professionals review.**

Everything below serves that sentence. Three properties make it enforceable rather
than aspirational:

| Property | Mechanism | Test |
|---|---|---|
| The decision path performs no I/O | Zero network calls inside the safety plane | Engine self-test; refusal tests |
| The model cannot alter a finding | No model call inside the engine | Severity law suite |
| Every finding traces to a rule | Finding carries source and severity | Rule tests |

**Determinism is a safety property, not a performance one.** A probabilistic engine
cannot be regression-tested, cannot be validated, and cannot be approved by a hospital
clinical governance committee. Removing determinism would not degrade the product; it
would remove the ability to know whether the product is correct.

---

## 2. Tier structure

Two service tiers share one clinical law.

| Tier | Runtime | Role | Tests |
|---|---|---|---|
| **API** | Python / FastAPI | Canonical safety engine, FHIR adapter, vision, NLG | 518 |
| **Web** | TypeScript / Next.js / Prisma | Professional workflow, review queue, copilot, tenancy | 550 |
| **Shared** | `packages/contracts` | Condition-code equivalence law, contract types | Exercised by both suites |

### 2.1 Why two tiers and not one

The Python tier is the reference implementation of the safety law and the natural home
for numerical and ML-adjacent work. The TypeScript tier is where the professional
workflow lives, because the UI, the session model and the tenant scoping are all
web-native.

**Two implementations of one clinical law is a defect generator.** The control is the
parity harness (§5), not the hope that both teams read the spec.

### 2.2 The duplication that was accepted and the duplication that was not

| Duplicated | Accepted? | Why |
|---|---|---|
| Safety rules (interaction, contraindication, dose) | **Yes, with a parity gate** | Both tiers must screen without a network round-trip |
| Condition-code equivalence | **No — extracted to `packages/contracts`** | The alias law drifted once already; one source, both consumers |
| Identity matching | Partially | Same CSV, compiled differently per tier |

---

## 3. Layer map

| Layer | Responsibility | Location | Boundary rule |
|---|---|---|---|
| **Perception** | Text → candidate medication lines with confidence | `web/src/lib/ai/extraction`, `api/app/vision.py` | Proposes; never decides |
| **Identity** | Candidates → typed medication identity or explicit unknown | `web/src/lib/safety/dataset.ts`, `api/app/safety/engine.py` | Never merges brand/ingredient/strength/form |
| **Gate** | Confidence → confirm queue or proceed | `web/src/lib/safety/gate.ts` | Fail-closed; below threshold blocks |
| **Safety plane** | Rule evaluation → findings | `api/app/safety/`, `web/src/lib/safety/` | No I/O; deterministic |
| **Verdict** | Findings → severity-banded output | `api/app/verdict.py`, `web/src/lib/verdict` | Severity law applies |
| **Workflow** | Review queue, reconciliation, plans, adherence | `web/src/app/api/**` | Human decision recorded immutably |
| **Tenancy** | Principal → scope predicate | `web/src/lib/session.ts` | Required argument; no optional org |
| **Auth** | Session → authenticated principal or refusal | `web/src/lib/auth-gate.ts` | Default-deny; fail-closed on error |
| **Edge** | Request ID, rate limit, CSP, origin check | `web/src/proxy.ts`, `api/app/middleware_security.py` | Mirrored contract across tiers |

### 3.1 The two boundaries that are enforced by the type system

This is the architectural idea most worth preserving, and it appears twice:

| Boundary | Mechanism | Failure it prevents |
|---|---|---|
| Tenant isolation | `scopeFor(principal: Principal)` — required argument | An optional org argument would let every call site keep compiling while serving tenant 1 |
| Identity geography (planned) | `candidates(tokens, country)` — required argument | An optional country would let a brand resolve against the wrong market's catalogue |

**The arity break is the safety property.** A compiler error is a better control than
a code review, because it fires on every future call site.

---

## 4. Data flow, end to end

```
Prescription text
   │
   ├─ perception (model or deterministic fallback)  ── proposes lines + confidence
   │
   ├─ identity resolution ── typed identity | UNRESOLVED | AMBIGUOUS
   │        │
   │        └─ below threshold ──► confirm queue ──► human decision ──► established
   │
   ├─ safety plane (no I/O, no model)
   │        ├─ interaction rules      (9,660 pairs)
   │        ├─ contraindication rules (1,267 rules / 43 codes)
   │        ├─ dose caps              (305 molecules)
   │        ├─ duplicate / combination
   │        └─ QT set                 (47 entries)
   │
   ├─ verdict ── severity-banded findings + explicit gaps
   │
   └─ persistence ── prescription row with full provenance
            │
            └─ pending queue item ──► blocks plan creation until resolved
```

### 4.1 The blocking property

**A pending review blocks any downstream workflow that would treat the identity as
confirmed.** Enforced by `assertPlanAllowed`; tested in the queue suite. This is the
structural expression of "no automatic confirmation of ambiguous medication identity".

---

## 5. Shared-law mechanisms

### 5.1 Parity harness

`eval/parity/`, `tools/parity_v4.py` … `parity_v8.py`. Runs both implementations over a
shared corpus and asserts agreement.

**Status:** exists and is exercised. The README's 164/164 corpus-law-v12 figure was
**not re-executed during this programme** and is therefore
`IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED`. Parity is currently a tested property at a
point in time, not a continuously enforced gate.

### 5.2 Compile-time table generation

The web tier compiles the CSVs into `tables.generated.ts` and
`dose-caps.generated.ts` at build time, so the browser-tier engine has the same data
without a runtime file read. The generated files are hash-checked against the manifest.

### 5.3 Corpus integrity

`data/manifest.json` hash-pins 22 files; a gate fails the build if the bytes differ
from the reviewed bytes. This is the mechanism that caught the CRLF checkout defect
documented in `AUDIT.md` R-01.

---

## 6. Security architecture (summary)

Full detail in `SECURITY_ARCHITECTURE.md`. The five mechanisms that matter:

| Control | Implementation | Verified by |
|---|---|---|
| Authentication | `guard()` on all 11 patient-data routes; default-deny | 550 web + 518 API tests |
| Tenancy | Required `Principal` on every patient query | `tests/tenancy.test.ts` |
| Session lifecycle | Hashed tokens; idle 8h + absolute 30d; revocation | Session tests |
| Password storage | scrypt N=2^15 r=8 p=1; parameters travel with the hash | Password tests |
| Edge protection | Nonce CSP, rate limiting, origin check, body size cap | `proxy.security.test.ts`, `limits.test.ts` |

---

## 7. Known architectural gaps

Ranked by consequence. Each is recorded in the technical debt register with a
remediation.

| # | Gap | Consequence | Severity |
|---|---|---|---|
| 1 | **No rule registry** — corpus-level provenance only | A rule cannot be versioned, deactivated or rolled back individually; no rule is clinically signed | **High** |
| 2 | **No population gate** — paediatric/renal patients screened against adult caps | Direct patient risk (H-09) | **High** |
| 3 | **No coverage disclosure** — out-of-corpus pairs silently unexamined | Direct patient risk (H-02) | **High** |
| 4 | `country` not required on identity resolution | Blocks every market outside India; silent cross-market identity risk | **High** (international) |
| 5 | SQLite, not PostgreSQL | Cannot scale to multi-tenant enterprise; no row-level security | High |
| 6 | Process-local rate limits and metrics | Multi-instance deployment breaks both | Medium |
| 7 | No audit export or integrity chain | Breach scoping impossible; enterprise requirement unmet | Medium–high |
| 8 | No encryption at rest or key management | Blocks real patient data | High |
| 9 | No CI release gates | A failing clinical suite does not block a merge | Medium |
| 10 | No dependency or container scanning | Unknown supply-chain exposure | Medium |

### 7.1 The gaps that are architectural rather than additive

Gaps 1 and 4 are structural: retrofitting a rule registry after thousands of rules
exist means backfilling provenance for every one, and retrofitting a required `country`
argument after adapters exist means editing every call site and hoping each chose
correctly. **These two should be closed before the corpus or the adapter count grows.**

---

## 8. Scalability posture

| Dimension | Current | Limit | Path |
|---|---|---|---|
| Request throughput | Single process | Vertical | Stateless engine scales horizontally once rate limiting is shared |
| Data volume | SQLite file | Single-writer contention | PostgreSQL migration |
| Tenants | Application-layer scoping | No DB-level enforcement | PostgreSQL RLS |
| Corpus size | 22 hash-pinned files | In-memory load | Acceptable to ~100k rules |
| Multi-region | Not supported | — | Residency design required first |

**The engine is the easy part to scale** — it is deterministic and stateless. The
database and the tenancy model are the constraints.

---

## 9. What a technical diligence reviewer should conclude

1. The architecture is coherent and the central safety law is enforced structurally, not by convention.
2. Determinism is genuine and is the product's most defensible technical property.
3. Test coverage is unusually strong for the stage (1,068 tests).
4. The rule registry and the population gate are the two substantive architectural
   gaps, and both carry clinical consequence.
5. The database and tenancy model will not carry an enterprise deployment without a
   PostgreSQL migration.
6. Nothing in the architecture is novel; the discipline around it is above average.

**Do not conclude that the architecture implies clinical validity.** It does not. It
implies the software does what it says, which is a different and smaller claim.
