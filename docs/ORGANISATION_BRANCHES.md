# ORGANISATION_BRANCHES — branch registry foundation (P5-1 / P5-9)

**Document ID:** OPS-ORG-002
**Date:** 2026-12-30
**Status:** admin-only branch registry implemented and tested; staff/patient
assignment, branch-scoped access and per-branch analytics are not built.

## What was added

### Schema (additive)

- New `Branch` table: `id`, `organizationId`, `name`, `createdAt`, `updatedAt`.
  `organizationId` is a foreign key to `Organization` with `onDelete: Cascade`;
  names are unique within an organisation (`@@unique([organizationId, name])`)
  and indexed by organisation. Branches start empty; no existing row changes.

### Service `apps/web/src/lib/org-branches.ts`

- `listOrgBranches(principal)` — admin-only, own organisation, alphabetical;
  missing organisation is 404.
- `createOrgBranch(principal, {name})` and
  `renameOrgBranch(principal, {branchId, name})` — admin-only and require a
  real authenticated actor. Names are trimmed, 1–80 characters and reject
  control characters. Duplicate names within the organisation are 409; a
  foreign or missing branch on rename is 404. Writes audit
  `org.branch_created` / `org.branch_renamed` with `{organizationId, actorId}`
  and branch name/old/new name; no patient data.
- The anonymous dev-open owner can list but cannot create/rename (401);
  viewer/caregiver/clinician/reviewer are 403. There is no delete API.

### Routes

| Route | Capability | Notes |
|---|---|---|
| `GET /api/org/branches` | `admin` | list the caller organisation's branches |
| `POST /api/org/branches` | `admin` + authenticated actor | body `{name}` |
| `PATCH /api/org/branches` | `admin` + authenticated actor | body `{branchId, name}` |

### UI

The Team tab has a **Branches** section listing the organisation's branches and
an **Add branch** form (maxLength 80, existing StatusLine/AlertLine, disabled
when `canManage:false`). The form does not rename; rename is API-only for now.

## Tests and evidence

- `apps/web/tests/org-settings.test.ts` — **8 tests / 75 assertions** (4
  organisation-name tests + 4 branch tests): own-org list/create, isolation,
  duplicate 409 (reusable in another organisation), trimmed names, audit
  old/new, org-scoped rename, foreign 404, invalid-name 400, dev-open write 401
  and non-admin 403.
- Auth e2e `apps/web/e2e-auth/auth.spec.ts` (18 tests): viewer/caregiver/clinician
  GET/POST `/api/org/branches` 403 and owner GET 200.
- Team e2e seeds a temporary branch in `org_demo`, asserts the **Branches**
  heading, the branch row and **Add branch** control, runs axe, then removes
  the branch. WCAG 2.2 + theme 26/26 local.
- Full isolated web suite after this change: **785 tests / 49 files / 12 478
  assertions**, 0 fail; API unchanged at 600. Typecheck, lint and next build
  pass.

## Not built

- Branch assignment for staff or patients, branch-scoped access/RLS,
  per-branch analytics, branch-level invitations or links, branch deletion,
  and rename UI (rename API exists).
- Organisation registration UI, other organisation settings and email delivery
  remain unbuilt.
