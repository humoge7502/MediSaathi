# ONBOARDING_PLAYBOOK — how a clinic would be onboarded (not yet a product flow)

**Document ID:** PROD-ONB-001
**Date:** 2026-12-27

> **Honest status.** There is **no self-service B2B onboarding in the product**:
> no organisation registration UI, no branches, no staff invitations, no
> role-based navigation. What exists is a single-organisation, single-patient
> demo surface. This playbook describes the manual, human-operated steps a
> controlled evaluation would require — it is a plan, not a working feature.

## Steps (manual, today)

1. **Eligibility and lawful basis** — a written agreement with the clinic, the
   data-processing role decided and any required consent/notice documented
   (human/legal decisions — HRD-15, privacy decisions).
2. **Entity + licence check** — company incorporated and the data licensing
   position resolved before any real patient data is used (`HRD-01..09`).
3. **Deployment** — see `docs/DEPLOYMENT.md`; set `MEDISAATHI_AUTH_DEV_OPEN` **off**
   (default) so `guard()` enforces login; configure secrets via environment
   (never in the repo).
4. **Organisation row** — created via the database (`ensureDefaultOrganization`)
   — there is no registration UI yet.
5. **Users and roles** — user rows created with a scrypt hashed password and a
   role (`owner/admin/clinician/reviewer/caregiver/viewer`); login via
   `/api/auth/login`. Role capability policy is provisional (HRD-18).
6. **Patient registration** — created via the served-patient scope; the current
   build serves one patient per organisation. **Multi-patient is not supported.**
7. **First verification** — run the demo fixture flow to confirm the UI,
   the population gate refusal behaviour, and the audit rows.
8. **Training and safety briefing** — clinicians must be told that the product
   is **not clinically validated, not regulator-approved**, has no approved
   clinical rules (T6=0), and that refusals route to a pharmacist/physician.

## Not available (gaps the mandate targets)

Self-service registration, branches, invitations/email, role-based navigation,
institutional reporting, subscription/billing — all absent (tracker Phases Five/
Eight/Nine). An external pilot is **not** authorised: see
`docs/RELEASE_READINESS.md` (NOT READY FOR EXTERNAL PILOT).
