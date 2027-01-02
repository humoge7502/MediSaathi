# ARCHITECTURE_ASSESSMENT.md — system design, boundaries and target state

**Report ID:** AUDIT-002
**Assessment date:** 2026-12-24
**Base commit:** `6a56decda0a43b364cac050a4076baccbc6aed90` (`master`)
**Audit branch:** `claude/medisaathi-global-platform`
**Method:** direct measurement — file inventory, line counts, dependency manifests, route-decorator extraction, Prisma schema read, and runtime reference-table tracing across both safety planes. Every figure below was produced by a command run in this session.

---

## 1. What exists, measured

### 1.1 Two tiers of unequal maturity

| Tier | Location | Files | Lines | Test files | Verified result |
|---|---|---|---|---|---|
| Verification API | `apps/api/app` | 23 | 5,232 | 24 | **468 passed** |
| Product app — logic | `apps/web/src/lib` | 28 | 46,367 | — | — |
| Product app — routes | `apps/web/src/app` | 23 | 2,120 | — | — |
| Product app — UI | `apps/web/src/components` | 18 | 3,393 | — | — |
| Shared contracts | `packages/contracts` | 2 | 435 | — | — |
| Evaluation harness | `eval` | 4 | 682 | — | — |
| Build / data tooling | `tools` | 22 | 7,018 | — | — |
| **Web tier total tests** | `apps/web/tests` | 26 | — | 26 | **509 pass, 0 fail, 10 845 assertions** |

**Reading the 46,367 lines correctly.** `apps/web/src/lib` is dominated by generated data tables (`tables.generated.ts`, `dose-caps.generated.ts`), which are build outputs from `tools/build_web_dataset.py`. Hand-written engine logic is a small fraction. Do not mistake generated reference data for hand-authored complexity, and do not cite 46k lines as evidence of engineering depth — it is evidence of a large compiled formulary.

### 1.2 The safety plane is genuinely dual-language

Two independent implementations of the same rules exist:

| Concern | Python | TypeScript |
|---|---|---|
| Interaction / contraindication engine | `apps/api/app/safety/engine.py` | `apps/web/src/lib/safety/engine.ts` |
| Dose caps | `apps/api/app/safety/dosing.py` | `apps/web/src/lib/safety/dose-caps.generated.ts` |
| Frequency parsing | `apps/api/app/safety/frequency.py` | `apps/web/src/lib/safety/frequency.ts` |
| Longitudinal regimen | `apps/api/app/safety/regimen.py` | `apps/web/src/lib/safety/regimen.ts` |
| Confidence gate | `apps/api/app/gate.py` | `apps/web/src/lib/safety/gate.ts` |

`engine.py` loads exactly three CSVs at boot — `brands.csv` (line 131), `interactions.csv` (line 144), `contraindications.csv` (line 149). `dosing.py` loads `reference/dose_caps.csv` at line 65. This is a real pure-Python, zero-network rule engine, not a model call wearing a rules-shaped wrapper.

**This is the architectural asset.** "The model reads, the rules decide" is implemented, not aspirational. The two ports are held together by a cross-engine parity corpus at `eval/parity/` — 164 golden cases at corpus law v12.

**The one gap in that guarantee:** parity pins *single-prescription* behaviour. `docs/TECH_DEBT.md` TD-12 records that no regimen golden corpus pins the longitudinal screen. A divergence between the Python and TypeScript regimen implementations would not be caught by CI.

### 1.3 Reference data: five tables decide, and two tables nobody reads

Runtime tracing of every load path in both safety planes:

| Table | Runtime consumer | Role |
|---|---|---|
| `data/brands.csv` | API + web | Brand → molecule resolution |
| `data/interactions.csv` | API + web | Pairwise interaction screening |
| `data/contraindications.csv` | API + web | Context-keyed contraindications |
| `data/reference/dose_caps.csv` | API + web | Per-molecule daily caps |
| `data/reference/qt_prolonging.csv` | API + web | QT class |
| `data/reference/faers_pvpi_signals.csv` | **none** | 148 banded signal pointers + PvPI mapping |
| `data/reference/adherence_studies.json` | **none** | 8 structured adherence studies |
| `data/reference/salad_confusables.csv` | build-time only | Look-alike / sound-alike pairs |
| `data/reference/molecule_aliases.csv` | build-time only | Identity normalisation |
| `data/reference/molecule_merges.csv` | build-time only | Identity merges |
| `data/reference/rxnorm_molecule_map.csv` | build-time only | RxNorm mapping |
| `data/reference/pmbjp_molecule_repairs.csv` | build-time only | Identity repairs |

The build-time tables are legitimate inputs to `tools/build_web_dataset.py`, which emits the generated TypeScript tables. The two **none** rows are different: they are hash-pinned in `data/manifest.json`, presented as reviewed content, and consumed by no path — runtime, build, test or tool. Full treatment in `DATA_AND_LICENCE_AUDIT.md` DL-3.

### 1.4 Persistence: single-tenant SQLite, and no migration history at all

```
datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}
```

Twelve models: `Patient`, `Prescription`, `ConfirmQueueItem`, `QueueTransition`, `TherapyPlan`, `Medication`, `Dose`, `EscalationEvent`, `CaregiverLink`, `ReminderSetting`, `AuditLog`, `Metric`.

**There is no `User`, `Organization`, `Tenant`, `Membership` or `Role` model.** Multi-tenancy is not partially present — it is entirely absent.

**`apps/web/prisma/` contains `schema.prisma` and nothing else.** There is no `migrations/` directory. Schema evolution is `db push`, not a versioned migration history.

That is a defensible choice for a demonstration and disqualifying for a regulated deployment. In a clinical product every schema change must be reconstructible, reviewable and reversible years after the fact — "the database has whatever `schema.prisma` said on the day it was pushed" is not an auditable record. This is the strongest technical argument for doing the PostgreSQL move now rather than later: you must build migration history anyway, and the tenancy change gives you the reason.

### 1.5 Commercial asymmetry: the sellable features are on the weaker tier

Route decorators extracted from `apps/api/app/routers/api.py` — sixteen:

```
POST /prescriptions                              GET  /prescriptions/{id}/queue
POST /prescriptions/upload                       GET  /prescriptions/{id}/queue/history
POST /prescriptions/{id}/confirm                 GET  /prescriptions/{id}/explanation
POST /prescriptions/{id}/queue/resolve           GET  /prescriptions/{id}/fhir
POST /consent                                    GET  /prescriptions/{id}/price
POST /consent/{id}/revoke                        GET  /formulary/search
GET  /consent/{id}                               POST /adr-reports
GET  /prescriptions/{id}
```

Three capabilities exist **only** in the Python tier:

| Capability | API tier | Web tier |
|---|---|---|
| Consent lifecycle (record, read, revoke) | ✅ three routes | **absent** |
| ADR (adverse drug reaction) reporting | ✅ `POST /adr-reports` | **absent** |
| FHIR export | ✅ (partial — see §1.6) | **absent** |

Meanwhile the web tier is where the product actually lives: the UI, the adherence loop, the escalation path, 509 tests.

So the customer buys from the tier that has those features, and uses the tier that does not. A hospital that asks "can we export to our FHIR server?" is asking the web tier a question it cannot answer. This is the highest-value structural fix after tenancy, and it is mostly *lifting existing code across a boundary*, not writing new code.

### 1.6 Interoperability: 2 of 14 required resources

`apps/api/app/fhir.py` is 179 lines and emits exactly two resource types: `MedicationRequest` and `Provenance`.

A conformant R4 bundle for this product's data would require, at minimum, twelve more: `Patient`, `Practitioner`, `Organization`, `Medication`, `MedicationStatement`, `Dosage`, `Observation`, `Condition`, `AllergyIntolerance`, `CarePlan`, `DetectedIssue`, `AuditEvent`.

Current coverage: **14%**. There is no ABDM adapter, no CDSCO metadata, no FDA/DailyMed catalogue adapter, no NHS/EU adapter, no HSA adapter.

The gap is one of **serialisation, not of underlying data** — `DetectedIssue` maps onto findings the engine already produces, and `AuditEvent` maps onto `AuditLog` rows that already exist. The data is there; the encoder is not.

### 1.7 No abstraction at the model-provider boundary

The web tier takes `z-ai-web-dev-sdk ^0.0.18` as a direct runtime dependency. A search for `interface *Adapter` or `abstract class` across `apps/web/src/lib` and `apps/api/app` returned **nothing**.

Consequence: "the LLM is swappable, the laws are not" is architecturally *intended* but not *enforced by a seam*. Changing vendors means editing perception call sites, not swapping an implementation behind an interface.

Mitigating, and worth stating plainly: the **product** survives model loss even though the **codebase** lacks the seam. `extraction.engine === "deterministic-fallback"` is a first-class path in `/api/verify`, and the plane still produces interaction, contraindication and combination verdicts without a model. Availability is real; portability is what's missing.

### 1.8 Security architecture: strong defence in depth, no perimeter

**Present and verified (read from source):**

| Control | Location |
|---|---|
| CSP with per-request nonce, `'strict-dynamic'`, no `'unsafe-inline'` for scripts | `apps/web/src/proxy.ts`; `layout.tsx` opts into dynamic rendering |
| Sliding-window rate limiter, security headers, request-ID propagation | `apps/api/app/middleware_security.py` |
| Bounded body reading | `apps/api/app/bounded_body.py` |
| MIME allow-list + signature agreement + HEIF brand recognition | upload path (RES-5) |
| Deny-by-default destructive reset, constant-time token compare | `apps/web/src/app/api/seed/route.ts` |
| `X-Forwarded-For` honoured only when `MEDISAATHI_TRUST_PROXY=1` | `apps/web/src/proxy.ts:59` |

**Absent:**

| Gap | Consequence |
|---|---|
| Authentication of any kind | Every route serves any caller |
| Authorization | No role, permission or policy exists |
| Tenant isolation | `scopePatient()` = `db.patient.findFirst()` |
| Shared rate limiting | `const buckets = new Map<string, Bucket>()` at `proxy.ts:70` — effective limit is N× behind N workers |

The perimeters are well built. There is no perimeter.

---

## 2. Target architecture

### 2.1 Invariants that must never regress

These five properties are the entire commercial and clinical defensibility of the product. Every architectural decision below is subordinate to them.

1. **The deterministic plane is total.** Every decision resolves without network. If every model endpoint vanished, verification still runs and still refuses.
2. **The model is perception only.** It may propose identity and confidence. It may never select a verdict, suppress a finding, or confirm an identity.
3. **Missing data is never a negative finding.** Absence of a contraindication row is absence of evidence, and must surface as such.
4. **Every published number is traceable** to a run manifest and a dataset hash.
5. **No threshold changes to improve a benchmark.** A threshold changes only with documented clinical rationale and a named reviewer.

**Invariant 1 has a direct architectural consequence that is easy to lose:** authentication must not create a network dependency. A hosted identity provider in the critical path turns a network partition into a clinical availability incident — a pharmacist locked out of verification while a patient waits. This single constraint drives §2.3.

### 2.2 Topology

```
                 ┌──────────────────────────────────┐
  clinician ────▶│  Web tier (Next.js 16)           │
  pharmacist     │  · session auth (cookie)         │
  admin          │  · org-scoped RBAC               │
                 │  · review workspace + consent    │
                 │  · ADR capture                   │
                 └──────────────┬───────────────────┘
                                │ internal contract
                 ┌──────────────▼───────────────────┐
                 │  Verification API (FastAPI)      │
                 │  · deterministic safety plane    │
                 │  · FHIR R4 adapters              │
                 │  · country rulepacks             │
                 └──────────────┬───────────────────┘
                                │
          ┌─────────────────────┼─────────────────────┐
   ┌──────▼──────┐      ┌───────▼──────┐      ┌───────▼───────┐
   │ PostgreSQL  │      │ Object store │      │ Job queue     │
   │ + RLS       │      │ (uploads)    │      │ (async evals) │
   └─────────────┘      └──────────────┘      └───────────────┘
```

### 2.3 Identity and tenancy — decided

**Decision: first-party session-cookie authentication with server-side session records; Argon2id password hashing; PostgreSQL row-level security as the tenant backstop. A hosted identity provider is *not* the primary mechanism.**

**Rationale:** invariant 1. SAML/OIDC remain *optional federated entry points* for enterprise buyers who require them, layered on top of first-party sessions, never replacing them.

| Concern | Decision |
|---|---|
| Credential | Argon2id (via `node:crypto` `argon2` or `scrypt` fallback), per-user salt, tuned cost |
| Session | Opaque 256-bit random token, stored hashed, `HttpOnly; Secure; SameSite=Lax` cookie |
| Lifetime | 12 h idle / 7 d absolute (clinician); 1 h / 8 h (admin) |
| Revocation | Server-side row; deletion is immediate and auditable |
| MFA | TOTP, mandatory for `clinical_reviewer` and `org_admin` |

| Role | Verify | Confirm queue | Override finding | Admin | Read audit |
|---|---|---|---|---|---|
| `viewer` | ✅ | ❌ | ❌ | ❌ | own org |
| `clinician` | ✅ | ✅ | ❌ | ❌ | own org |
| `clinical_reviewer` | ✅ | ✅ | ✅ reasoned + logged | ❌ | own org |
| `org_admin` | ✅ | ✅ | ❌ | ✅ | own org |
| `platform_admin` | — | — | — | ✅ | all, logged |

**"Override finding" is the only path that may contradict the deterministic plane.** It is restricted to a reviewed clinical role, requires a written reason, writes an immutable audit row, and is reported downstream as an override — never silently folded into a `pass`. That constraint comes directly from the mission's prohibition on AI or workflow override of deterministic safety rules; a human override is permitted only when it is attributable and visible.

### 2.4 Persistence — PostgreSQL 16 with RLS

| Item | Current | Target |
|---|---|---|
| Engine | SQLite | PostgreSQL 16 |
| Isolation | none | RLS on `organization_id` |
| Schema evolution | `db push` (no history) | versioned Prisma migrations, reviewed |
| Backup | file copy | PITR + tested restore |
| Audit | `AuditLog` append | append-only, monthly partitions, WORM export |

SQLite must remain supported for local development and the offline demo. The migration must not break the "clone and run" path — that path is what makes the project demonstrable to a design partner on a laptop.

### 2.5 Interoperability target — country rulepacks

| Framework | Current | Target |
|---|---|---|
| FHIR R4 | 2/14 | full medication-lifecycle coverage, validated against the official validator |
| ABDM (India) | none | adapter behind `CountryRulepack` |
| CDSCO (India) | none | regulatory metadata |
| FDA / DailyMed (US) | none | catalogue adapter |
| EMA / EU MDR | none | adapter + MDR classification mapping |
| MHRA (UK) | none | adapter |
| HSA (Singapore) | none | adapter |

**Country rulepacks are *the* internationalisation seam.** The engine already treats dose caps as data rather than code. The rulepack formalises that: a jurisdiction supplies dose caps, scheduling restrictions, labelling requirements and reporting obligations, and the engine loads them without knowing which country it is in. This is the design decision that makes "India + international simultaneously" a configuration exercise rather than a fork.

### 2.6 Observability target

Present: database-backed metrics on the web tier, process-local counters on the API tier, request IDs, an audit table.

Target: OpenTelemetry traces across web → API → rule engine; structured logs with patient identifiers **removed at the emitter**, not filtered downstream; and a dashboard whose every number is reproducible from a documented query.

The "removed at the emitter" detail is not pedantry. A log pipeline that carries identifiers and removes them at the sink is one misconfiguration away from a breach, and the misconfiguration is invisible until it matters.

---

## 3. Architectural risks, ranked

| # | Risk | Severity | Note |
|---|---|---|---|
| R-1 | No authentication or tenancy in a product handling medication records | **CRITICAL** | Blocks every clinical deployment and every enterprise sale |
| R-2 | Per-process rate limiting in a multi-worker target | HIGH | Effective limit = N × configured |
| R-3 | No migration history on a schema about to change substantially | HIGH | The Postgres move is the forcing function — fix it during the move |
| R-4 | Regimen parity unpinned between the two planes | HIGH | TD-12 — silent divergence in the longitudinal screen |
| R-5 | Two reference tables pinned but unread | MEDIUM | False impression of capability — DL-3 |
| R-6 | No provider abstraction at the model boundary | MEDIUM | Vendor migration touches perception call sites |
| R-7 | FHIR at 2/14 | MEDIUM | Interoperability sold before it is delivered |
| R-8 | 46k-line `src/lib` with no enforced module boundary | MEDIUM | Growing coordination cost; needs a lint boundary rule |

---

## 4. Release classification

| Area | Classification |
|---|---|
| Deterministic safety plane (Python) | `IMPLEMENTED_AND_TESTED` — 468 tests |
| Deterministic safety plane (TypeScript) | `IMPLEMENTED_AND_TESTED` — 509 tests |
| Cross-engine single-Rx parity | `IMPLEMENTED_AND_TESTED` — 164 cases |
| Cross-engine **regimen** parity | `DOCUMENTED_ONLY` — TD-12 |
| Dataset hash gates | `IMPLEMENTED_AND_TESTED` — 22/22 verified this session |
| Authentication | `BLOCKED` — not started |
| Authorization / RBAC | `BLOCKED` — not started |
| Multi-tenancy | `BLOCKED` — not started |
| PostgreSQL migration | `BLOCKED` — not started |
| Migration history | `BLOCKED` — no `migrations/` directory exists |
| FHIR R4 | `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` — 2 of 14 |
| Country rulepacks | `DOCUMENTED_ONLY` |
| Model provider abstraction | `DOCUMENTED_ONLY` |
| Consent lifecycle | `IMPLEMENTED_AND_TESTED` (API) / **absent** (web) |
| ADR reporting | `IMPLEMENTED_AND_TESTED` (API) / **absent** (web) |
| Shared rate limiting | `BLOCKED` — TD-7, TD-18 |
| Clinical validation with real patients | `HUMAN_APPROVAL_REQUIRED` |

---

## 5. Build order, by unblocking power

1. **Principal + session + organisation model** — unblocks tenancy, audit attribution, RBAC and every enterprise claim.
2. **PostgreSQL + RLS + migration history** — unblocks regulated deployment. Do it with (1), not after, because both are the same schema conversation.
3. **Rule provenance metadata** — reviewer, approval date, effective/expiry, licence per rule. Unblocks every clinical-governance statement. Schema decision now; migration later.
4. **Regimen parity corpus** — closes R-4 before the longitudinal screen is sold.
5. **Consent + ADR + FHIR lifted into the web tier** — closes the asymmetry in §1.5. Mostly porting existing code.
6. **Shared rate limiter** — small; removes a trivially discovered defect.
7. **Provider abstraction** — before any second vendor relationship.
8. **Country rulepacks** — before the first international deployment, never after.

---

**Sign-off:** none. This document records measured state and a recommended target state. It makes no clinical, regulatory or compliance claim. Any change to the safety plane requires the approvals enumerated in `CLINICAL_GAP_REGISTER.md`.
