# STAFF_INVITATIONS — adding a user to a clinic without a shared password

**Document ID:** ORG-INV-001
**Date:** 2026-12-28
**Status:** backend + **public acceptance page** + **workspace Team tab (admin
create/list/revoke with the one-time link shown once)** implemented and tested;
**no email delivery.** (Organisation registration `/register` (P8-1), the branch
registry, multi-patient selection, staff lifecycle and consent records exist —
tracker Phases Five/Eight.) **Invitee page:** `/invite/[token]` → `src/components/invite-accept.tsx`.
**Admin UI:** workspace tab "Team" → `src/components/app/team.tsx`.

## What it is

A clinic administrator creates an invitation for an email + role. The API
returns a one-time token **once** (to be delivered out-of-band — there is no
email service in this build). The invitee accepts it with a password at a
public endpoint; the system creates the `User` in the inviting organisation with
the invited role and sets the same session cookie the login route sets.

## Data model (`StaffInvitation`)

| Field | Meaning |
|---|---|
| `id` | cuid |
| `organizationId` | the inviting organisation (FK, Cascade on org delete) |
| `email` | normalised lower-case email (invitee must not already be a `User`) |
| `role` | one of `ROLES` (owner/admin/clinician/reviewer/caregiver/viewer) |
| `tokenHash` | **SHA-256** of the raw token; the raw token is never stored |
| `invitedById` | the inviting principal's user id (nullable on demo path) |
| `expiresAt` | creation + 7 days (`INVITATION_TTL_MS`) |
| `acceptedAt` / `revokedAt` | lifecycle stamps; single-use |

## Service (`apps/web/src/lib/staff-invitation.ts`)

- `createStaffInvitation(principal, {email, role})` — requires `admin`
  capability. Validates email and role. **Only an `owner` may invite another
  `owner`** (an admin inviting an owner is 403). Refuses an email that is
  already a user (409, one message for "in this clinic" and "elsewhere").
  Re-inviting the same email revokes the previous pending invitation (token
  rotation). Returns the raw 32-byte base64url token once. Audit
  `staff.invitation.created` with `{organizationId, actorId}`.
- `listStaffInvitations(principal)` — admin only; caller's organisation only,
  newest first, max 200; returns status (`pending` / `accepted` / `revoked` /
  `expired`); never returns token/hash.
- `revokeStaffInvitation(principal, id)` — admin only; an id from another
  organisation is **404**; an accepted invitation is 409; revoking twice is
  idempotent; audit `staff.invitation.revoked`.
- `acceptStaffInvitation({token, password})` — public (no principal):
  - malformed/unknown/revoked/expired token → one generic **400**;
  - already accepted → **409**;
  - password checked by `passwordProblem` (>= 12 chars, not repetitive); the
    email itself cannot be the password → 400; nothing is written on refusal;
  - if the email has become a user in the meantime → 409;
  - inside one transaction: a **conditional** update
    (`acceptedAt: null, revokedAt: null, expiresAt > now`) claims the
    invitation; if it updates 0 rows (replay/concurrent caller) → 409; creates
    the `User` with the scrypt hash (`hashPassword`) in the inviting
    organisation with the invited role; revokes other pending invitations for
    that email; any failure rolls the claim back;
  - mints a session via `createSession`; audit `staff.invitation.accepted`
    (actor = new user, organisation = inviting org).

## Routes

| Route | Capability | Notes |
|---|---|---|
| `GET /api/staff/invitations` | `admin` | list for the caller's organisation |
| `POST /api/staff/invitations` | `admin` | `{email, role}` → `{invitation, token}` — token disclosed once |
| `POST /api/staff/invitations/revoke` | `admin` | `{invitationId}` |
| `POST /api/auth/accept-invite` | public (token is the credential) | `{token, password}` → creates user + sets HttpOnly SameSite=Lax session cookie; path under `/api/auth/` (auth-gate allowlist) and same-origin proxy check |

## Invitee page (`/invite/[token]`)

Public route `src/app/invite/[token]/page.tsx` renders the client component
`src/components/invite-accept.tsx`: labelled Password and Confirm password
fields (hint: at least 12 characters), client-side checks (length, match),
POST to `/api/auth/accept-invite`; success announces "Invitation accepted. You
are signed in." through the shared `StatusLine` and shows "Your account is
ready" + Open Vaidya link; API errors go through `AlertLine`. The API sets the
HttpOnly SameSite=Lax session cookie, so after acceptance the user is signed
in. The page is `robots: noindex` and inherits the root nonce CSP; it owns
`<main id="main">` for the skip link. Being the ninth UI writer it is added to
the pinned writer list in `tests/status.test.ts`.

E2E: `e2e-auth/auth.spec.ts` test 18 (auth-enforced build; numbered after the password change/reset API and UI tests) — owner login →
`POST /api/staff/invitations` → fresh browser opens `/invite/<token>` → axe
scan (no serious/critical) → password → accepted status → `page.request`
`/api/metrics` 200 → Prisma confirms the user in `org_e2e_auth` with role
`clinician`; fixture rows cleaned up. Local run 2026-12-28: auth suite
**18 passed** (timeout raised to 120 s because the
browser test takes ~24–36 s). CI runs the suite in the `web-e2e` job.

## Admin Team tab (workspace)

`src/components/app/team.tsx`, mounted as the "Team" tab in
`src/components/workspace.tsx` (tenth pinned UI writer in
`tests/status.test.ts`; roles list comes from the client-safe `src/lib/roles.ts`
that `session.ts` re-exports). It loads `GET /api/staff/invitations` into a
skeleton-then-list view, offers an Email + Role form that posts
`POST /api/staff/invitations`, shows the resulting one-time link
(`<origin>/invite/<token>`) in a read-only field with "shown once, not stored"
copy (StatusLine announces "Invitation created…"), lists invitations with role
/ status / expiry, and lets a pending invitation be revoked
(`POST /api/staff/invitations/revoke`; "Invitation revoked."). Empty state is
the shared `EmptyState`; errors go through `AlertLine`; a read-only role sees
the API 403 message. No email is sent.

E2E `e2e/team.spec.ts` (main dev-open suite) drives it: open Team → create →
one-time link matches `/invite/<token>` → row shows pending → axe scan
(wcag2a/2aa/21a/21aa/22aa; no serious/critical) → revoke → status revoked;
its invitation row is deleted via Prisma afterwards. The "Team" tab was added
to the product-spec section loop and the wcag22 reflow tab list; local runs:
team 1 passed, product 17 passed, wcag22 15 passed (2026-12-28). Full web
suite: 676 tests / 37 files / 11,480 assertions, 0 fail.

## Tests

`apps/web/tests/staff-invitation.test.ts` — **18 tests / 98 assertions** against
a temp Prisma SQLite DB: token stored only as hash; raw token never in the row;
role escalation (admin cannot invite owner, owner can; admin can invite admin);
clinician cannot create/list/revoke (403); invalid email/role 400; existing
user email 409; re-invite revokes the old token; list is org-scoped and exposes
no token; revoke org-scoped (foreign id 404), idempotent, accepted 409; valid
acceptance creates user in inviting org with role, scrypt hash, acceptedAt, a
working session (`principalFromToken` resolves the user/org/role), attributed
audit; single-use 409 on replay; expired 400 and status `expired`; weak /
email-as-password refused without burning the invitation; malformed/unknown
token generic 400; email-became-user 409; routes: bad token 400, empty invite
body 400, list 200. Full web suite at this change: 676 tests / 37 files /
11,465 assertions, 0 fail; typecheck and lint clean.

Not covered by automated tests: concurrent acceptance from two processes beyond
the conditional-claim design; email delivery (none exists); an admin
invitation UI (none exists); HTTP-only checks of revoke/expiry (service-level
tests cover them).

## Not built / open

- No email delivery — an operator must share the token/link manually (the Team
  tab shows the link once; the invitee page is `/invite/[token]`).
- Organisation registration (`/register`, P8-1), the branch registry,
  organisation settings and the multi-patient registry now exist (tracker
  Phases Five/Eight); the invitation flow in this document is unchanged.
- Role change and deactivation are implemented in `docs/STAFF_MANAGEMENT.md`
  (2026-12-29); remove-user and self-service profile are still not built.
  Password reset is
  implemented in the HTTP API and UI (`/api/staff/password-resets` +
  `/api/auth/reset-password`; `/login`, `/reset/[token]`, the workspace Account
  tab and the Team Password reset section — see `docs/PASSWORD_MANAGEMENT.md`);
  no email delivery yet.
- Invitation to an email that is a user elsewhere answers the same 409 as one in
  this clinic; the admin must check the email with the invitee.
- Policy: role definitions and who may invite owners remain provisional (HRD-18).
