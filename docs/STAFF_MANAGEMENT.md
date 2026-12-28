# STAFF_MANAGEMENT — role changes and account deactivation

**Document ID:** OPS-STAFF-002
**Date:** 2026-12-29
**Status:** implemented and tested. Invitations are documented separately in
`docs/STAFF_INVITATIONS.md`.

## Model

- `User.disabledAt DateTime?` is a nullable activation flag: null means active,
  a timestamp means disabled. This is an additive nullable column with no data
  rewrite; existing users are active by default.
- There is no delete-user flow. Disabled rows are retained for audit, queue
  history and recovery. A disabled account is refused at login, at every
  session lookup and at session creation.
- The role vocabulary remains the existing owner/admin/clinician/reviewer/
  caregiver/viewer set. Role definitions and capability assignments remain the
  provisional engineering policy recorded as HRD-18.

## Routes (all guarded, admin capability)

| Route | Method | Notes |
|---|---|---|
| `/api/staff/users` | GET | Staff directory for the caller's organisation: `id`, `email`, `role`, `disabledAt`, `isSelf`; never a password hash, session token or reset token. Returns `canManage` (false for the anonymous dev-open principal). |
| `/api/staff/users/role` | POST | Body `{ userId, role }`. Changes a role and revokes the target's live sessions. Requires an authenticated actor. |
| `/api/staff/users/status` | POST | Body `{ userId, disabled: boolean }`. Deactivates or reactivates. Deactivation revokes live sessions and pending password-reset tokens; reactivation also revokes any session row created while disabled so it cannot be resurrected. Requires an authenticated actor. |

## Guards and semantics

- Organisation-scoped: a user id from another clinic and an unknown id both
  answer 404 `Staff member not found`.
- Only an admin (`roleAllows(role, "admin")`) may list or act. Mutations also
  require an authenticated principal; the anonymous dev-open owner may list but
  has `canManage: false`.
- Only an owner may manage another owner account, matching invitations and
  admin-issued password resets.
- A caller cannot change their own role or deactivate their own account.
- An organisation must keep at least one active owner; demoting or deactivating
  the last active owner is refused with 409. The guard is also evaluated inside
  the same transaction as the update.
- A disabled target cannot have its role changed until it is reactivated.
- A role change takes effect on the next request (the session lookup reads the
  current user role) and the target is signed out immediately.
- Disabled users are excluded from the queue reviewer directory and are refused
  as queue assignees.

## Authentication and recovery effects

- Login for a disabled account returns the same public `401 Invalid email or
  password` as a wrong password (no account-state oracle). It writes an
  `auth.login_failed` audit row with reason `account_disabled` and `actorId`
  null; no password or token is recorded.
- `principalFromToken` refuses a disabled user even if an unrevoked session row
  exists. `createSession` also refuses disabled or missing users.
- Issuing a password reset for a disabled account is a 409; an old reset token
  is revoked on deactivation and a token presented while disabled is refused
  with the generic invalid-link message.
- Reactivation clears `disabledAt`; all previous sessions remain revoked. The
  user signs in again.

## Audit

`staff.role_changed` records `{ targetUserId, oldRole, newRole }`;
`staff.deactivated` / `staff.reactivated` record
`{ targetUserId, targetRole }`. All carry the caller's organisation and actor
id. No password, session token or reset token is stored in audit metadata.

## UI

The Team tab has a **Staff members** section (admin-only list). Each row shows
the email, active/deactivated state, a role select and a Deactivate/Reactivate
button. Controls are disabled for self, already-disabled role changes and when
the page is in the anonymous dev-open demo (`canManage: false`). Success goes
through the existing StatusLine and failures through AlertLine; no new
aria-live region was added.

## Tests and evidence

- `apps/web/tests/staff-management.test.ts` — **8 tests / 80 assertions**:
  org-scoped credential-free directory; non-admin refusal; role change with
  session revocation and attributed audit; validation/self/owner/foreign-target
  refusals; authenticated-actor requirement; self and last-owner guards;
  deactivation revoking sessions and reset tokens; disabled login with audit
  reason; reset issue/accept refusal; reviewer-directory exclusion; late-session
  rejection; reactivation not reviving old sessions; audit rows.
- Auth e2e `apps/web/e2e-auth/auth.spec.ts` (18 tests) extends the existing
  owner test over real HTTP with staff listing, role change, deactivation and
  self-deactivation refusal, and adds the staff routes to the viewer 403 checks.
- Full web suite after this change: **755 tests / 47 files / 12 236
  assertions**, 0 fail; API unchanged at 600. Typecheck, lint and next build
  pass. Auth e2e 18/18; product 17/17, Team 1/1, WCAG 2.2 + theme 26/26 locally.

## Deployment

Run the existing schema push (`bunx prisma db push --skip-generate`, or the
container's db-push step) before serving the new code. The change is an additive
nullable SQLite column and does not rewrite existing rows. `bunx prisma generate`
was run locally so the client types include `disabledAt`; CI runs it in both
web jobs.

## Not built

- No delete-user flow, no self-service profile change, no owner-transfer
  ceremony, no notifications, no MFA/SSO and no device/session list.
- Queue items or comments assigned to a now-disabled user are not reassigned
  automatically; the directory excludes that user from new assignments, while
  historical attribution stays intact.
- No forced password change on reactivation.
