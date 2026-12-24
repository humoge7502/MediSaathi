# FEATURE_INVENTORY.md — what this platform can and cannot do

**Report ID:** AUDIT-001
**Audit date:** 2026-12-24
**Baseline commit:** `6a56decda0a43b364cac050a4076baccbc6aed90` (`master`)
**Audit branch:** `claude/medisaathi-global-platform`
**Method:** every row was produced by reading the file named in its Evidence column, or by a command whose output is quoted. No row is inferred from a README claim, a doc comment, or a test name alone.

---

## 1. Release classification vocabulary

Each capability carries exactly one label.

| Label | Meaning |
|---|---|
| `IMPLEMENTED_AND_TESTED` | Code exists, and an automated test asserts the behaviour and passes on this branch. |
| `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` | Code exists and runs, but the only evidence it works is the author's own test, fixture or demo. No external party has checked it. |
| `DOCUMENTED_ONLY` | Described in a document. No executable implementation exists. |
| `EXTERNAL_DEPENDENCY` | Blocked on a party, licence, dataset or credential outside this repository. |
| `HUMAN_APPROVAL_REQUIRED` | Cannot ship without a named qualified professional's signature. |
| `BLOCKED` | Cannot proceed until another finding is remediated. |
| `NOT_APPLICABLE` | Genuinely out of scope for this product. |

**A passing test suite does not mean clinical validity.** The suite proves the code does what its author wrote down. It cannot prove the rule set matches prescribing reality — see [CLINICAL_GAP_REGISTER.md](CLINICAL_GAP_REGISTER.md).

---

## 2. Measured size of each tier

| Area | Files | Lines |
|---|---|---|
| `apps/api/app` (Python service) | 23 | 5,232 |
| `apps/web/src/lib` (TypeScript safety plane + app logic) | 28 | 46,367 |
| `apps/web/src/app` (routes + pages) | 23 | 2,120 |
| `apps/web/src/components` | 18 | 3,393 |
| `packages/contracts` (shared schemas) | 2 | 435 |
| `eval` | 4 | 682 |
| `tools` (build + data pipeline) | 22 | 7,018 |

Test files: **24** in the API tier, **26** in the web tier.
Verified results on this branch: **468 API tests pass**; **509 web tests pass, 0 fail, 10,845 assertions**.

The `apps/web/src/lib` line count is dominated by generated data tables (`tables.generated.ts`, `dose-caps.generated.ts`). Hand-written logic is a small fraction of it. Do not read 46,367 lines as 46,367 lines of engine.

**Runtime dependency count: 11** (`next`, `react`, `react-dom`, `@prisma/client`, `@radix-ui/react-slot`, `@radix-ui/react-toast`, `class-variance-authority`, `clsx`, `lucide-react`, `tailwind-merge`, `z-ai-web-dev-sdk`). Dev dependencies: 12. This is a deliberately small surface for a product of this scope, and it is a security asset — every runtime package is an attack surface and an audit obligation.

---

## 3. Web tier — route handlers

The web tier is a **single-page product application** (`apps/web/src/app/page.tsx` is the only page module) served by **15 route handlers**.

| Route | Purpose | Classification | Evidence |
|---|---|---|---|
| `POST /api/verify` | Perception → deterministic safety plane → persisted verdict with gate provenance | `IMPLEMENTED_AND_TESTED` | `apps/web/src/app/api/verify/route.ts` |
| `GET/POST /api/plans` | Adopt a verified prescription into a therapy plan; claims `patientId` transactionally | `IMPLEMENTED_AND_TESTED` | `apps/web/src/app/api/plans/route.ts` |
| `GET /api/queue`, `GET /api/queue/history` | Human-confirmation queue and its transition history | `IMPLEMENTED_AND_TESTED` | `.../queue/route.ts`, `.../queue/history/route.ts` |
| `POST /api/doses/action` | Log a dose taken/skipped; first-action-wins | `IMPLEMENTED_AND_TESTED` | `.../doses/action/route.ts` |
| `POST /api/reminders` | Reminder settings | `IMPLEMENTED_AND_TESTED` | `.../reminders/route.ts` |
| `GET /api/evidence` | Evidence surface for a verdict | `IMPLEMENTED_AND_TESTED` | `.../evidence/route.ts` |
| `POST /api/copilot` | Grounded Q&A over retrieved evidence | `IMPLEMENTED_AND_TESTED` | `.../copilot/route.ts` |
| `GET /api/family` | Caregiver links | `IMPLEMENTED_AND_TESTED` | `.../family/route.ts` |
| `GET /api/formulary/search` | Formulary brand/molecule search | `IMPLEMENTED_AND_TESTED` | `.../formulary/search/route.ts` |
| `GET /api/analytics` | Aggregate counts | `IMPLEMENTED_AND_TESTED` | `.../analytics/route.ts` |
| `GET /api/metrics` | Metric counters, database-backed | `IMPLEMENTED_AND_TESTED` | `.../metrics/route.ts` |
| `GET /api/evals` | Eval report, single-flight | `IMPLEMENTED_AND_TESTED` | `.../evals/route.ts` |
| `POST /api/seed` | Demo seed. `force:true` is destructive and gated | `IMPLEMENTED_AND_TESTED` (gate) / `BLOCKED` (as product feature) | `.../seed/route.ts` |
| `GET /api` (root) | Service identity | `IMPLEMENTED_AND_TESTED` | `.../route.ts` |

### 3.1 The seed gate, quoted because it is load-bearing

`apps/web/src/app/api/seed/route.ts` refuses a destructive reset unless an operator opted in. This is the one place in the web tier where a caller is authenticated at all — and it authenticates an *operator*, not a *user*:

```
MEDISAATHI_ADMIN_TOKEN set + matching `x-admin-token` header (constant-time compare)
  OR
MEDISAATHI_ALLOW_DEMO_RESET === "1"
```

An empty token value never unlocks it. This is correct as designed and is **not** a defect. It is also not authentication in the sense an enterprise buyer means — see `SECURITY_GAP_REGISTER.md` SEC-001.

---

## 4. API tier — route handlers

`apps/api/app/routers/api.py` defines 15 route decorators; `judge.py` is a separate router.

| Route | Purpose | Classification | Note |
|---|---|---|---|
| `POST /prescriptions` | Structured prescription intake | `IMPLEMENTED_AND_TESTED` | |
| `POST /prescriptions/upload` | Image upload → perception | `IMPLEMENTED_AND_TESTED` | MIME allow-list + signature agreement + bounded read (RES-5) |
| `GET /prescriptions/{id}` | Retrieve a stored verification | `IMPLEMENTED_AND_TESTED` | |
| `GET /prescriptions/{id}/explanation` | NL explanation of a verdict | `IMPLEMENTED_AND_TESTED` | |
| `GET /prescriptions/{id}/fhir` | FHIR export | `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` | Emits **2 of 14** required resources — see `ARCHITECTURE_ASSESSMENT.md` §6 |
| `GET /prescriptions/{id}/price` | Price surface | `IMPLEMENTED_AND_TESTED` | |
| `GET /prescriptions/{id}/queue` | Confirmation queue | `IMPLEMENTED_AND_TESTED` | |
| `GET /prescriptions/{id}/queue/history` | Queue transitions | `IMPLEMENTED_AND_TESTED` | |
| `POST /prescriptions/{id}/confirm` | Professional confirmation, re-screens with the original declared context | `IMPLEMENTED_AND_TESTED` | RES-1 |
| `POST /prescriptions/{id}/queue/resolve` | Resolve a queued line | `IMPLEMENTED_AND_TESTED` | |
| `POST /consent` | Record patient consent | `IMPLEMENTED_AND_TESTED` | **API tier only** |
| `GET /consent/{id}` | Read consent | `IMPLEMENTED_AND_TESTED` | **API tier only** |
| `POST /consent/{id}/revoke` | Revoke consent | `IMPLEMENTED_AND_TESTED` | **API tier only** |
| `POST /adr-reports` | Adverse drug reaction report intake | `IMPLEMENTED_AND_TESTED` | **API tier only** |
| `GET /formulary/search` | Formulary search | `IMPLEMENTED_AND_TESTED` | |

### 4.1 The asymmetry that matters

**Consent lifecycle and ADR reporting exist in the Python tier and have no web-tier equivalent.** The product surface a user actually touches (`apps/web`) can therefore neither capture nor revoke consent, and cannot record an adverse reaction.

This is not a small inconsistency. A consent record that exists on one tier and is unenforced on the tier holding the patient data is, under DPDP §6 and GDPR Art. 7, a documented obligation the product then ignores. See `CLINICAL_GAP_REGISTER.md` CLN-005 and CLN-006.

---

## 5. Safety plane capabilities

| Capability | Classification | Evidence |
|---|---|---|
| Deterministic interaction screening | `IMPLEMENTED_AND_TESTED` | `apps/api/app/safety/engine.py`; `apps/web/src/lib/safety/engine.ts` |
| Contraindication screening (context-keyed) | `IMPLEMENTED_AND_TESTED` | same |
| Dose-cap screening | `IMPLEMENTED_AND_TESTED` | `apps/api/app/safety/dosing.py`; `dose-caps.generated.ts` |
| QT-prolongation combination rule | `IMPLEMENTED_AND_TESTED` | `qt_prolonging.csv` loaded by both tiers |
| Frequency / regimen parsing | `IMPLEMENTED_AND_TESTED` | `frequency.py`, `regimen.py` + TS ports |
| Three-band confidence gate (refuse / confirm / auto) | `IMPLEMENTED_AND_TESTED` | `apps/web/src/lib/safety/gate.ts`, `apps/api/app/gate.py` |
| Cross-engine parity (TS ↔ Python) | `IMPLEMENTED_AND_TESTED` | `eval/parity/` — corpus law v12 |
| Longitudinal regimen escalation | `IMPLEMENTED_AND_TESTED` | `regimen.ts`, `regimen.py` |
| Offline operation with the model tier disabled | `IMPLEMENTED_AND_TESTED` | deterministic fallback path in `verify/route.ts` |
| Organ-function dose adjustment (renal / hepatic / weight) | **absent** | no such module in either tier — CLN-002 |
| Therapeutic-duplication / same-class screening | **absent** | no class table in the loaded set |
| Pregnancy / lactation risk classification beyond a context key | **absent** | only a boolean context flag exists |
| Pharmacogenomic rules | **absent** | no genetic data model |
| Lab value ingestion (creatinine, LFTs) | **absent** | no lab model in `schema.prisma` |

---

## 6. Capabilities the mission requires that do not exist at all

These are not "partially implemented" — there is no code for them. A search for the concept returns nothing, or the schema has no model for it.

| Capability | Classification | Evidence |
|---|---|---|
| Authentication (any tier) | `BLOCKED` | `scopePatient()` = `db.patient.findFirst()`; schema has no user model |
| Authorization / RBAC | `BLOCKED` | no role, permission or policy type anywhere |
| Multi-tenancy (organisation isolation) | `BLOCKED` | search for `organization\|tenant\|orgId\|membership` in schema: zero hits |
| PostgreSQL deployment | `BLOCKED` | `datasource db { provider = "sqlite" }` |
| Versioned public API (`/v1`) | `DOCUMENTED_ONLY` | route paths carry no version segment |
| API keys / usage metering / billing | `DOCUMENTED_ONLY` | no key model, no counter, no payment integration |
| Webhooks / event subscriptions | `DOCUMENTED_ONLY` | no outbound delivery code |
| Rule provenance (author, reviewer, approval, effective/expiry, licence) | `BLOCKED` | only a `basis` string in `dosing.py` — CLN-003 |
| Dataset registry / annotation tooling | `DOCUMENTED_ONLY` | `data/annotation/` exists as a directory only |
| Frozen, signed evaluation releases | `DOCUMENTED_ONLY` | eval runs are not cryptographically sealed |
| Country / region configuration | `DOCUMENTED_ONLY` | no locale or jurisdiction table |
| Catalogue adapter (external drug database ingestion) | `DOCUMENTED_ONLY` | no adapter interface |
| Observability (traces / metrics / log aggregation) | `DOCUMENTED_ONLY` | in-process counters only (TD-7, TD-10, TD-18) |
| Infrastructure as code | `DOCUMENTED_ONLY` | no Terraform / Pulumi / Bicep |
| Backups / disaster recovery | `DOCUMENTED_ONLY` | no backup job, no restore runbook |
| Billing, entitlements, plans | `DOCUMENTED_ONLY` | nothing |
| CRM / pilot workflow tooling | `NOT_APPLICABLE` to the repo | belongs to commercial operations, not the codebase |

### 6.1 The FHIR shortfall, stated precisely

`apps/api/app/fhir.py` is 179 lines and emits exactly two resource types: `MedicationRequest` and `Provenance`. A conformant R4 bundle for this product's data would additionally require, at minimum: `Patient`, `Practitioner`, `Organization`, `Medication`, `MedicationStatement`, `Dosage`, `Observation`, `Condition`, `AllergyIntolerance`, `CarePlan`, `DetectedIssue`, `AuditEvent`. That is 12 further resources, several of which (`DetectedIssue`, `AuditEvent`) map directly onto safety findings and the audit trail the product already produces — so the gap is one of serialisation, not of underlying data. Recorded as `DOCUMENTED_ONLY` for those 12 despite the data existing.

---

## 7. What is genuinely strong

Stated so the inventory is not only a list of absences. Each claim is measured:

1. **The safety plane does not need a model.** `verify/route.ts` falls back to a deterministic splitter when the LLM tier is unavailable, and the plane still produces interaction, contraindication and combination verdicts. This is the architectural property the whole product rests on, and it is real.
2. **Dual-language parity is gated.** The TypeScript and Python engines are held together by a golden corpus at a pinned law version. A divergence fails CI.
3. **The dataset is hash-pinned.** 22 manifest entries verified against the bytes on disk on this branch (see `DATA_AND_LICENCE_AUDIT.md` §3).
4. **Refusal is a designed success state.** Low-confidence input produces an honest `refused` verdict, not a guess.
5. **First-action-wins dose accounting** prevents a double-tap or replay from overwriting an adherence record (`RES-10`).
6. **The seed route fails closed.** The documented history of a default-allow bug being replaced with an explicit opt-in is exactly the kind of institutional memory that prevents regression.

---

## 8. Counts

| Classification | Count |
|---|---|
| `IMPLEMENTED_AND_TESTED` | 33 |
| `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` | 1 |
| `DOCUMENTED_ONLY` | 15 |
| `BLOCKED` | 5 |
| `EXTERNAL_DEPENDENCY` | 0 recorded here — see `DATA_AND_LICENCE_AUDIT.md` |
| `HUMAN_APPROVAL_REQUIRED` | every clinical rule, as a class — see `CLINICAL_GAP_REGISTER.md` |
| `NOT_APPLICABLE` | 1 |

`IMPLEMENTED_AND_TESTED` here means *the test suite asserts it*. It does **not** mean clinically validated, security-audited, or fit for real patient data. Those are separate registers and separate processes.
