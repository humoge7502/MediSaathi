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
  read comments. Escalation flags, the read-only escalated case list and optional routing to a senior reviewer exist (P5-15); a separate signed approval-record workflow is not built.
- **Present (backend + UI, 2026-12-30):** branch registry with staff/patient
  assignment and per-branch counts (`docs/ORGANISATION_BRANCHES.md`);
  institutional analytics with CSV exports and reviewer workload
  (`docs/ORG_ANALYTICS.md`); multi-patient registry — list, create, select and
  **edit** (`/api/patients`, Patients tab — the row Edit action opens an
  "Edit patient" form, P5-13);
  **staff invitations** (Team tab + public `/invite/[token]`,
  `docs/STAFF_INVITATIONS.md`) and **staff lifecycle** (role change /
  deactivate, `docs/STAFF_MANAGEMENT.md`); read-only audit export
  (`docs/SECURITY_ARCHITECTURE.md`); **self-service organisation registration**
  (public `/register` → `POST /api/auth/register`, P8-1,
  `docs/ONBOARDING_PLAYBOOK.md`); **consent record register** (append-only
  `ConsentRecord`, `GET/POST /api/consents`, plus a consent card in the
  Patients panel, not enforced and no policy — P5-16/P5-17,
  `docs/global-platform/PRIVACY_ARCHITECTURE.md` §6);
  **escalation routing** to a same-organisation reviewer (P5-15,
  `docs/REVIEW_WORKFLOW.md`); **per-patient care team** — assign/remove/list a
  same-organisation clinical reviewer per patient (API + **Care team** card in
  the Patients panel, coordination label, no access derived — P5-18/P5-19);
  **patient follow-ups** — create/list/resolve a clinician's follow-up task per
  patient (API + **Follow-ups** card in the Patients panel, no notification, no
  workflow gated — P5-20/P5-21, `docs/FOLLOW_UPS.md`).
- **Absent:** email delivery and email verification, role-based navigation,
  branch-scoped access, access derived from the care team, consent enforcement
  or a consent policy, patient delete, escalation notifications. See tracker
  Phase Five.

## 3. Roles (implemented by capability gate, provisional policy HRD-18)

`owner`, `admin`, `clinician`, `reviewer`, `caregiver`, `viewer` — with
capabilities `read`, `care_write`, `clinical_write`, `admin`
(`docs/ACCESS_CONTROL_MATRIX.md`).

## 4. Not implemented, stated

Guided onboarding wizard/checklist (organisation registration itself exists at
`/register`); billing is foundation-only (models, service, disabled provider,
admin read route — no payment collection); consent enforcement and any consent
policy/retention schedule (a consent record register and its Patients-panel
card exist); access derived from the care team (assignment and its Patients
card exist); branch-scoped access (branch assignment is a label);
patient delete (edit exists in the Patients tab); email delivery or
verification; escalation notifications.
