# ORGANISATION_BRANCHES — branch registry and staff/patient assignment (P5-1 / P5-9 / P5-10)

**Document ID:** OPS-ORG-002
**Date:** 2026-12-30
**Status:** admin-only branch registry **and staff/patient assignment** implemented
and tested; branch-scoped access and per-branch analytics are not built.

## What was added

### Schema (additive)

- `Branch` table: `id`, `organizationId`, `name`, `createdAt`, `updatedAt`.
  `organizationId` is a foreign key to `Organization` with `onDelete: Cascade`;
  names are unique within an organisation (`@@unique([organizationId, name])`)
  and indexed by organisation.
- **Assignment (2026-12-30, additive nullable columns):** `User.branchId` and
  `Patient.branchId`, each a nullable FK to `Branch` with `onDelete: SetNull`
  and an index. `null` means unassigned; no existing row changes and no
  branch-scoped access is derived from the column yet. `Branch` gains the
  `users` / `patients` relation fields so counts can be read.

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
- **Assignment (2026-12-30):**
  - `assignStaffToBranch(principal, {userId, branchId})` and
    `assignPatientToBranch(principal, {patientId, branchId})` — admin-only and
    require a real authenticated actor. `branchId: null` unassigns. The target
    (user or patient) and the branch must both belong to the caller's
    organisation; a foreign or missing id is a single `404 "Not found"` (same
    status and message — no existence oracle). An unchanged assignment is a
    no-op with no audit row. Writes audit `org.branch_staff_assigned` /
    `org.branch_staff_unassigned` / `org.branch_patient_assigned` /
    `org.branch_patient_unassigned` with `{organizationId, actorId}` and ids
    only (`{userId|patientId, branchId}` — no patient name or clinical data).
  - `listOrgBranches` now also returns `staffCount` and `patientCount` per
    branch (Prisma `_count` over the new relations).
  - `listOrgStaff` (and `GET /api/staff/users`) now returns `branchId` and
    `branchName` per staff member.

### Routes

| Route | Capability | Notes |
|---|---|---|
| `GET /api/org/branches` | `admin` | list the caller organisation's branches with staff/patient counts |
| `POST /api/org/branches` | `admin` + authenticated actor | body `{name}` |
| `PATCH /api/org/branches` | `admin` + authenticated actor | body `{branchId, name}` |
| `POST /api/org/branches/staff` | `admin` + authenticated actor | body `{userId, branchId \| null}` |
| `POST /api/org/branches/patients` | `admin` + authenticated actor | body `{patientId, branchId \| null}` |

### UI

The Team tab has a **Branches** section listing the organisation's branches
(each row now shows `N staff · N patients`) and an **Add branch** form
(maxLength 80, existing StatusLine/AlertLine, disabled when `canManage:false`).
Staff members rows carry a **branch select** (disabled without manage rights or
while no branch exists) that calls `POST /api/org/branches/staff`. Patient
assignment is API-only (no patient UI control yet); rename is API-only.

## Tests and evidence

- `apps/web/tests/org-settings.test.ts` — **8 tests / 75 assertions** (4
  organisation-name tests + 4 branch tests): own-org list/create, isolation,
  duplicate 409 (reusable in another organisation), trimmed names, audit
  old/new, org-scoped rename, foreign 404, invalid-name 400, dev-open write 401
  and non-admin 403.
- `apps/web/tests/org-branch-assignment.test.ts` — **6 tests / 60 assertions**:
  staff assign/unassign + audit actor/meta, idempotent re-assign writes no row,
  foreign user/branch/missing branch share one `404 "Not found"` and the
  foreign row is unmodified, non-admin 403 / dev-open 401 / malformed ids 400 /
  missing org 404, patient assign/unassign + audit, branch staff/patient counts
  per organisation, patient cross-org and role gating.
- `apps/web/tests/staff-management.test.ts` — directory-shape assertion updated
  for the two additive fields (`branchId`, `branchName`); 8 tests still pass.
- Auth e2e `apps/web/e2e-auth/auth.spec.ts` (18 tests): viewer/caregiver/clinician
  GET/POST `/api/org/branches` 403 and owner GET 200; 2026-12-30 adds POST
  `/api/org/branches/staff` and `/api/org/branches/patients` to the viewer /
  caregiver / clinician 403 checks and the owner 400 (gate passed, body
  rejected) check.
- Team e2e seeds a temporary branch in `org_demo`, asserts the **Branches**
  heading, the branch row and **Add branch** control, runs axe, then removes
  the branch. WCAG 2.2 + theme 26/26 local.
- Verified 2026-12-30 after the change: full isolated web suite **810 tests /
  52 files / 12 693 assertions**, 0 fail (includes the concurrent audit-chain,
  H-09 stored-context and escalated-list work); `bun run typecheck`, `bun run
  lint` and `bun run build` clean; `e2e-auth` **18/18 passed** locally against
  the production standalone build (including the two new admin-route checks);
  `e2e/team.spec.ts` **1/1 passed** (branch counts row + per-staff branch
  select + axe). API unchanged at 642.

## Not built

- Branch-scoped access/RLS (assignment is a label; it does not restrict what a
  principal can read), per-branch analytics, branch-level invitations or links,
  branch deletion, branch **rename UI** (rename API exists), and a **patient
  assignment UI** (API only).
- Organisation registration UI, other organisation settings and email delivery
  remain unbuilt.
