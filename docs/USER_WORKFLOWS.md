# USER_WORKFLOWS — the journeys the product actually supports today

**Document ID:** PROD-UW-001
**Date:** 2026-12-27

> Described from the code and existing tests, not from ambition. Where a B2B
> workflow does not exist it is named as absent.

## 1. Patient / caregiver journey (implemented)

1. **Verify** — enter or upload prescription lines → deterministic safety plane →
   verdict (pass / interaction / contraindication / duplicate / confirm_queue /
   refused). Low-confidence fields go to a **confirm queue** where a human
   confirms or rejects each one; the verdict is re-screened with the declared
   patient context (RES-1).
2. **Population gate (H-09)** — a declared paediatric/pregnancy/renal/hepatic
   patient is refused before any finding, with a human-review message;
   no plan is produced.
3. **Plan** — built only when the queue is empty and the verdict is not
   refused/confirm_queue; spoken-plan segments in English/Tamil/Hindi.
4. **Schedule & adhere** — reminders; dose acknowledged (taken/skipped) with a
   double-dose guardrail (first action wins); missed doses; PWA service-worker
   notifications.
5. **Family coordination** — caregiver links minted one-time (code shown once,
   later reads show only a hint); escalation events; acknowledgements.
6. **Copilot** — grounded explanation of a verdict only, with citation and
   refusal scopes; never sets a verdict.
7. **Report / analytics** — per-patient adherence analytics (active streak,
   adherence %, proportion of days covered).

## 2. Clinical staff journey (partially)

- A clinician can run verify, resolve the confirm queue, build a plan, manage
  reminders/doses via the same single-patient surface.
- **Present (backend + review console UI):** confirm-queue assignment, reviewer
  comments, reviewer directory and principal-derived attribution/audit
  (`docs/REVIEW_WORKFLOW.md`) — the console can assign a pending field, add and
  read comments. Escalation workflow and approval-record workflow are not built.
- **Present (backend + UI, 2026-12-30):** branch registry with staff/patient
  assignment and per-branch counts (`docs/ORGANISATION_BRANCHES.md`);
  institutional analytics with CSV exports and reviewer workload
  (`docs/ORG_ANALYTICS.md`); multi-patient registry — list, create, select and
  **edit** (`/api/patients`, Patients tab — the row Edit action opens an
  "Edit patient" form, P5-13);
  **staff invitations** (Team tab + public `/invite/[token]`,
  `docs/STAFF_INVITATIONS.md`) and **staff lifecycle** (role change /
  deactivate, `docs/STAFF_MANAGEMENT.md`); read-only audit export
  (`docs/SECURITY_ARCHITECTURE.md`).
- **Absent:** organisation self-registration onboarding, email delivery,
  role-based navigation, branch-scoped access, per-patient staff assignment,
  consent records, patient delete. See tracker Phase Five.

## 3. Roles (implemented by capability gate, provisional policy HRD-18)

`owner`, `admin`, `clinician`, `reviewer`, `caregiver`, `viewer` — with
capabilities `read`, `care_write`, `clinical_write`, `admin`
(`docs/ACCESS_CONTROL_MATRIX.md`).

## 4. Not implemented, stated

Clinic onboarding and organisation/branch setup as a self-service product UI
(no organisation registration flow); billing is foundation-only (models,
service, disabled provider, admin read route — no payment collection); consent
records beyond the API `consent` endpoints; per-patient staff assignment;
branch-scoped access (branch assignment is a label); patient delete (edit
exists in the Patients tab); email delivery.
