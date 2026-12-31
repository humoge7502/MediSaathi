# ORGANISATION_SETTINGS — the organisation display name (P5-7)

**Document ID:** OPS-ORG-001
**Date:** 2026-12-30
**Status:** implemented and tested. The only editable organisation setting in
this build is its display name.

## What exists

`Organization.name` already existed. This change exposes it through an
authenticated admin endpoint and the Team tab. No database change is involved.

## API

| Route | Method | Notes |
|---|---|---|
| `/api/org/settings` | GET | `guardWith("admin")`; returns `{ organization: { id, name } }` for the caller's organisation only. The anonymous dev-open owner may read the name. |
| `/api/org/settings` | POST | `guardWith("admin")` **and** a real authenticated actor; body `{ name }`. Always updates the caller's organisation (no organization id is accepted from the body). |

`src/lib/org-settings.ts` owns the checks:

- `name` must be a string; it is trimmed and must be 1–120 characters with no
  control characters (newlines, NUL, DEL). Invalid input is 400.
- A name identical to the current one is a no-op (no audit row).
- The update is org-scoped and writes `org.name_updated` with
  `{ oldName, newName }` and `{ organizationId, actorId }`. It never accepts a
  foreign organisation's id. A missing organisation row is 404.
- The dev-open anonymous owner can read but POST returns 401; a non-admin
  (viewer/caregiver/clinician/reviewer) gets 403.

## UI

The Team tab has an **Organisation settings** form with an `Organisation name`
input (maxLength 120) and **Save organisation name**. The existing Team data
load fetches `/api/org/settings` alongside invitations, audit, AI failures and
staff; the form uses the existing StatusLine/AlertLine, with saving state.
Controls are disabled and a sign-in hint is shown when `/api/staff/users`
reports `canManage:false` on the anonymous dev-open principal. No new writer
file or loading sentence was introduced.

## Tests and evidence

- `apps/web/tests/org-settings.test.ts` — **8 tests / 75 assertions** against a
  temp Prisma SQLite DB: admin/owner read of own org; foreign org isolation;
  non-admin 403; missing org 404; trimmed update; audit old/new name and actor;
  dev-open read/update (read allowed, update 401); invalid name 400s; four
  branch-registry tests (see `docs/ORGANISATION_BRANCHES.md`).
- Auth e2e `apps/web/e2e-auth/auth.spec.ts` (18 tests) extends the existing
  owner test with GET, rename and restore over real HTTP; viewer 403 includes
  `/api/org/settings`.
- Local browser evidence (2026-12-29): auth e2e 18/18, Team 1/1, product 17/17;
  WCAG 2.2 + theme 26/26 (two checks timed out in the bulk run under host load
  and passed when rerun individually). Full web suite after this change:
  **763 tests / 49 files / 12 308 assertions**, 0 fail; API unchanged at 600.
  Typecheck, lint and next build pass.

## Not built

- No timezone/locale/address/logo settings, subscription plan switch or email
  delivery. Organisation registration exists at `/register` →
  `POST /api/auth/register` (P8-1, `docs/ONBOARDING_PLAYBOOK.md`); the branch
  registry, staff/patient branch assignment, per-branch analytics/CSV and the
  care-team and consent cards exist (`docs/ORGANISATION_BRANCHES.md`,
  `docs/ORG_ANALYTICS.md`, `docs/USER_WORKFLOWS.md`). Branch-scoped access is
  still not built: assignment is a reporting label.
- No self-service organisation name change for non-admins and no ownership
  transfer flow.
