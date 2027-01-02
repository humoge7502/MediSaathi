# ONBOARDING PLAYBOOK — how a clinic is onboarded today

**Document ID:** PROD-ONB-001
**Date:** 2026-12-27 (Registration section 2026-12-30, P8-1)

> **Honest status.** Self-service organisation registration now exists: a public
> `/register` page calls `POST /api/auth/register`, which creates the
> organisation and its first `owner` account in one transaction, hashes the
> password (scrypt), starts a session and writes the audit event `org.registered`
> (`src/lib/org-onboarding.ts`). **Nobody verifies the email address** — there is
> no email delivery or confirmation in this build — and registration records no
> consent. After registering, the owner uses the workspace to set up branches
> (`docs/ORGANISATION_BRANCHES.md`), invite staff (`docs/STAFF_INVITATIONS.md`),
> and add patients (multi-patient registry, `docs/USER_WORKFLOWS.md`). The Team
> tab shows a derived **Getting started** checklist (branch, colleague, patient,
> consent, verification — P8-2); there is still no guided wizard, no role-based
> navigation and no billing UI. This playbook lists the manual, human-run
> steps a controlled evaluation would still require — the legal and clinical
> steps below are human decisions, not product features.

## Self-service registration (P8-1, 2026-12-30)

1. **Open `/register`** (linked from `/login` as "Create an organisation").
2. **Enter** organisation name (max 120 chars, no control characters), your
   email, and a password (at least 12 characters; the API refuses passwords
   that equal or contain the email — same policy as staff invitations).
3. **`POST /api/auth/register`** creates, in one Prisma transaction, one
   `Organization` and one `User` with role `owner` in that organisation; then
   opens a session (`medisaathi_session`, HttpOnly cookie, 30-day absolute
   expiry) and audits `org.registered` with the organisation name and role —
   never the credential. It creates no patient, no demo data and no branch.
4. **Refusals:** 400 for missing/invalid fields or a weak password; 409 for an
   email that already exists (no orphan organisation is written). The route is
   public by necessity (it sits under the `/api/auth/` allowlist) and has its
   own rate bucket in `src/proxy.ts` — default **5 registrations per hour per
   client** (`MEDISAATHI_RATE_REGISTER`, `MEDISAATHI_RATE_REGISTER_WINDOW`),
   separate from login and the generic write budget.
5. **Not done by registration:** email ownership is not proven; no consent is
   recorded; the new organisation starts empty.

## Steps (manual, today)

1. **Eligibility and lawful basis** — a written agreement with the clinic, the
   data-processing role decided and any required consent/notice documented
   (human/legal decisions — HRD-15, privacy decisions).
2. **Entity + licence check** — company incorporated and the data licensing
   position resolved before any real patient data is used (`HRD-01..09`).
3. **Deployment** — see `docs/DEPLOYMENT.md`; set `MEDISAATHI_AUTH_DEV_OPEN` **off**
   (default) so `guard()` enforces login; configure secrets via environment
   (never in the repo).
4. **Organisation + first owner** — self-service via `/register` (above), or an
   `Organisation` row created in the database (`ensureDefaultOrganization`).
5. **Users and roles** — the owner invites staff from the Team tab: an admin
   calls `POST /api/staff/invitations {email, role}` (only an owner may invite an
   owner), receives a one-time token to deliver out-of-band, and the invitee
   accepts at `/invite/[token]` → `POST /api/auth/accept-invite {token,
   password}` (`docs/STAFF_INVITATIONS.md`). Staff can later be re-roled or
   deactivated (`docs/STAFF_MANAGEMENT.md`). Role capability policy is
   provisional (HRD-18).
6. **Branches** — the owner creates branches in the Team tab and assigns staff
   and patients to them (`docs/ORGANISATION_BRANCHES.md`); branch assignment is
   a reporting label, not an access boundary.
7. **Patient registration** — add patients in the Patients tab (name, age, sex,
   declared contexts; the population gate reads age/context). One patient is
   "active" per session; the registry can hold many per organisation.
8. **First verification** — run the demo fixture flow to confirm the UI,
   the population gate refusal behaviour, and the audit rows.
9. **Training and safety briefing** — clinicians must be told that the product
   is **not clinically validated, not regulator-approved**, has no approved
   clinical rules (T6=0), and that refusals route to a pharmacist/physician.

## Not available (gaps the mandate targets)

Guided onboarding wizard (a derived five-step getting-started checklist exists
in the Team tab, P8-2), email delivery and email verification, role-based
navigation, branch-scoped access, billing UI and payment collection — all absent
or partial (tracker Phases Five/Eight/Nine). Consent records and the per-patient
care team exist in the API and the Patients panel. Billing has a backend foundation with
payment collection disabled (`docs/BILLING_FOUNDATIONS.md`). An external pilot
is **not** authorised: see `docs/RELEASE_READINESS.md` (NOT READY FOR EXTERNAL
PILOT).
