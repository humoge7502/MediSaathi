# ARCHITECTURE_CURRENT.md — the system as it is, not as a diagram claims

**Document ID:** ARCH-CURRENT-001
**Version:** 1.1
**Date:** 2026-12-30
**Canonical long-form:** `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`

> This is a summary written for the execution pass. Where it and
> `docs/ARCHITECTURE.md` disagree, the code wins and this file is to be corrected.

---

## 1. Two tiers, one law

```
  browser
     │
     ▼
┌───────────────────────────────┐          ┌─────────────────────────────────┐
│ apps/web  (Next.js 16)        │  optional │ apps/api (FastAPI, Python)      │
│  - routes: /api/verify,       │  HTTP     │  - perception (OCR / fixtures)  │
│    /api/plans, /api/queue,    │ ◄───────► │  - deterministic SafetyEngine   │
│    /api/doses/action,         │           │  - verdict assembly (gate law)  │
│    /api/family, /api/reminders│           │  - SQLite WAL store             │
│    /api/copilot, /api/auth/*  │           │  - NLG templates (en/ta/hi)     │
│  - TS safety plane (mirror)   │           │                                 │
│  - Prisma + SQLite            │           │                                 │
│  - PWA + service worker       │           │                                 │
└───────────────────────────────┘          └─────────────────────────────────┘
        │                                          │
        └──────────────┬───────────────────────────┘
                       ▼
         packages/contracts (Pydantic v2 boundary models, CONTEXT_CODES)
         data/ (CSV/JSON rule tables + sources manifest + dataset approval manifest)
```

**The two-plane law:** the model *reads*, the deterministic rules *decide*. The
AI layer may extract and explain; it never sets a verdict. Both engines are
separate implementations over the same tables, pinned together by the shared
164-case parity corpus (`eval/parity/golden.json`, law v13).

**The gate law (first match wins):** unusable input → refusal; low-confidence
fields → confirm queue; unmatched medicines → confirm queue; contraindication;
severe interaction; duplicate; moderate interaction; otherwise `pass`. A
plan may only be built when no queue item is outstanding.

**Population gate (new, hazard H-09):** before every rule, the declared patient
context is checked against an explicit exclusion set (paediatric, pregnancy,
lactation, renal/hepatic). A match returns `refused` with a reason and no
findings. Implemented in `apps/api/app/safety/population.py` and
`apps/web/src/lib/safety/population.ts`; the two sets are asserted equal by
test. Since 2026-12-30 the web tier's `/api/verify` and `/api/plans` merge the
selected patient's stored `contexts` and age-derived `age_under_*` band with
visit declarations (the browser can only add context); a refused base verdict
suppresses the regimen sub-verdict. Missing/undeclared inputs remain ungated,
and the boundary is still not clinically approved.

**Context lowering:** declared contexts still lower specific dose ceilings and
fire specific contraindications for *in-population* contexts (e.g. `age_over_65`
→ citalopram 20 mg). Out-of-population contexts now refuse instead.

---

## 2. Web tier — where things live

| Concern | Path |
|---|---|
| Safety plane (TS) | `apps/web/src/lib/safety/engine.ts` (`runSafetyPlane`), `dataset.ts`, `dose-caps.generated.ts`, `tables.generated.ts`, `frequency.ts`, `regimen.ts`, `gate.ts`, `population.ts` |
| Auth / session | `src/lib/auth-gate.ts` (`guard()`/`guardWith()`), `src/lib/session.ts`, `src/lib/password.ts`, `src/lib/account-security.ts`; routes `api/auth/login`, `logout`, `accept-invite`, `reset-password`, `api/account/password`, `api/staff/password-resets`; pages `/login`, `/reset/[token]`, workspace Account tab |
| Tenant/patient scope | `scopeFor(principal)` in `src/lib/session.ts` — organisation filter plus an optional active-patient cookie (owner/admin/clinician/reviewer) re-verified against the org on every request; tests `tests/ownership.test.ts`, `tests/tenancy.test.ts`, `tests/patients.test.ts` |
| Verification route | `src/app/api/verify/route.ts` — extract → safety plane → regimen escalation → persisted verdict |
| Queue / plans / doses | `src/app/api/queue`, `/plans`, `/doses/action`, `/reminders`, `/family` |
| AI | `src/lib/ai/*` — copilot with three gates, retrieval, evals; breaker; circuit breaker; model llm only for extraction/explanation |
| Audit / monitoring | `src/lib/audit-query.ts`; admin-only org-scoped `/api/audit`, `/api/audit/export`, `/api/audit/verify`, `/api/ai/failures`; per-organisation SHA-256 hash chain (`src/lib/audit-chain.ts`, `AuditChainHead`); Team read-only Audit activity / AI failure log sections; best-effort writes; no dashboard/alerting, scheduled verification, or external head anchor — see `docs/AUDIT_INTEGRITY.md` |
| Data layer | `prisma/schema.prisma` — SQLite via Prisma; no migrations dir observed (push-based) |

**Security posture (presence only, not a complete audit):** authentication
enforced via `guardWith(capability)` on patient-data routes (provisional policy
HRD-18); session expiry and revocation in `session.ts`; self-service password
change and admin-issued one-time resets in `account-security.ts`; CSRF/CSP
nonce in `src/proxy.ts`; in-memory rate limiting by default with optional
same-host SQLite shared store (`rate-store.ts`). See
`docs/global-platform/SECURITY_ARCHITECTURE.md` and
`docs/security/SECURITY_AUDIT.md` for the prior audit.

---

## 3. API tier — where things live

| Concern | Path |
|---|---|
| App / routes | `apps/api/app/main.py`, `app/routers/api.py` (v1 prefix), `app/routers/judge.py` (gated) |
| Safety engine | `app/safety/engine.py`, `dosing.py`, `frequency.py`, `regimen.py`, `population.py` |
| Verdict assembly | `app/verdict.py` (`assemble`, gate law + population gate) |
| Perception | `app/vision.py` (fixture parser / live vision, key-gated) |
| Store | `app/store.py` — SQLite WAL; `app/db.py` |
| NLG | `app/nlg/templates.py` — en/ta/hi |
| Security middleware | `app/middleware_security.py` — request-id, limiter, headers; `app/bounded_body.py` |
| FHIR | `app/fhir.py` |
| Queue | `app/queue.py` |

**Persistence** is SQLite in both tiers (separate databases). Multi-tenant
institutional persistence (organisations, branches, RBAC roles) is **not
implemented** — this remains an event/demo-shaped single-tenant product.

---

## 4. Data and its rights

- `data/sources.json` — provenance (what a dataset is).
- `data/dataset_approval.json` — approval decision per dataset (what it may be
  used for); enforced by `tools/check_dataset_approval.py`.
- `docs/DATASET_REGISTER.md`, `DATA_LICENSING_MATRIX.md`,
  `DATA_QUARANTINE_REGISTER.md`, `CLINICAL_DATA_PROVENANCE.md`.
- 7 of 8 clinical datasets are blocked for a commercial build (see registers).

**There is one copy of each clinical table and two engines read it**: the
Python tier loads the CSVs at runtime; the web tier reads generated TS modules
(`tools/build_web_dataset.py`, `tools/build_dose_caps.py`) whose hashes are
asserted equal in tests.

---

## 5. Duplicated logic (the architectural debt, stated plainly)

The safety plane exists twice — Python and TypeScript — by design, pinned by
the parity corpus. The cost is that every rule change must be made in both.
Known divergence risks are tracked (TD-12 regimen corpus, TD-13 fragile stratum,
TD-19/20 coverage) in `docs/TECH_DEBT.md`. The population gate is the latest
thing to be implemented twice; its boundary sets are asserted equal by a test.

---

## 6. What the architecture does not yet support

- Organisations/branches: organisation and user models exist and user roles are
  capability-checked; **staff invitations and lifecycle management (role change
  and deactivation) implemented** — `docs/STAFF_INVITATIONS.md`,
  `docs/STAFF_MANAGEMENT.md`. The organisation name setting is implemented
  (P5-7). A **branch registry foundation** (admin-only create/list/rename,
  Team tab) is implemented (P5-9); staff/patient branch assignment and
  per-branch analytics are implemented (P5-10/P5-12); organisation registration
  (`/register` → `POST /api/auth/register`, P8-1), the per-patient care team
  (P5-18, API + Patients-panel card P5-19) and the consent record register
  (P5-16, API + Patients-panel card P5-17) are implemented; **branch-scoped
  access and patient delete are not built.** **Multi-patient selection is implemented
  (2026-12-28)**: `src/lib/patients.ts`, `GET/POST /api/patients`,
  `POST /api/patients/select`, active-patient HttpOnly cookie re-verified in
  `scopeFor()`, workspace Patients tab (clinical roles only); **patient profile
  edit (P5-13)** — `PATCH /api/patients` plus the Patients-tab "Edit patient"
  form.
- Pharmacist review queue: **assignment, comments, escalation flag,
  resolved-review records and attribution backend, plus review-console UI for
  assignment/comments/escalation/resolved records** (`docs/REVIEW_WORKFLOW.md`,
  `src/lib/queue-review.ts`, `src/components/app/console.tsx`); escalation is
  flag-only (no routing/case workflow) and approval records are not built;
  org-level turnaround/pending-escalated counts and an aggregate CSV export are
  available via `/api/analytics/org`, `/api/analytics/org/export` and the
  Insights organisation operations panel (P5-3); an admin-only reviewer
  workload panel is in the Team tab.
- Billing: **technical foundation + read-only Team overview UI** (Prisma models,
  org-scoped service, disabled provider interface, admin read route and
  `apps/web/src/components/app/billing-overview.tsx` — `docs/BILLING_FOUNDATIONS.md`);
  no payment collection, no seeded plans/prices, no plan-limit enforcement in
  product routes, no UI to create plans/subscriptions or collect payment.
- Shared rate limiting / multi-worker counters: both tiers now have an optional
  same-host SQLite store (`MEDISAATHI_RATE_STORE=sqlite` + HMAC secret; web
  uses Prisma `RateLimitHit`); schema-fail/API counters remain per-process and
  no cross-host store exists (TD-7/TD-18, tracker P3-6).
- Encryption at rest / key management.
- Backup and restore runbooks and tests.
- Regulatory-grade change control (rule registry, approvals).
