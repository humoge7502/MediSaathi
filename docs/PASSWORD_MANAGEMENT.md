# PASSWORD_MANAGEMENT.md — password change and reset

**Document ID:** SEC-PWD-001
**Date:** 2026-12-28
**Status:** backend and UI implemented and tested; **no email delivery yet**

---

## Self-service password change

`POST /api/account/password` — body `{ currentPassword, newPassword }`.

- Requires a live authenticated session (`guardWith("read")`, then a real
  `userId`; the demo/dev-open anonymous principal is refused with 401).
- Verifies the current password with the same scrypt KDF used at login.
- Applies the shared policy: minimum 12 characters, not repetitive, not the
  account email, and different from the current password.
- Replaces the scrypt hash, revokes **every** session for the user (including
  the caller's), clears the session cookie, and writes
  `auth.password_changed` with organisation/actor attribution. The user signs
  in again with the new password.

## Admin-issued password reset

`POST /api/staff/password-resets` — body `{ email }`.

- Requires an authenticated `admin` capability (owner or admin). Only an
  owner may issue a reset for an owner account.
- Target is resolved by normalised email and must belong to the caller's
  organisation; a foreign or unknown email answers the same 404.
- The raw token is 32 random bytes (base64url), returned **once** and never
  stored or logged. Only its SHA-256 is stored in `PasswordResetToken`.
- TTL is **30 minutes** (`PASSWORD_RESET_TTL_MS`), single-use, and issuing a
  new token revokes older pending tokens for that user.
- Issuance immediately revokes the target's existing sessions.
- Audit action: `auth.password_reset_issued` (target id/role, no token).

`POST /api/auth/reset-password` — body `{ token, password }`.

- Public by necessity: the expiring single-use token is the credential.
  Same-origin mutation check and the generic proxy rate limit still apply.
- Uses the same password policy as above and rejects the password currently
  on the account.
- Claims the token with a conditional update inside a transaction, updates the
  scrypt hash, marks the token used, revokes every existing session and other
  pending reset tokens for the user. It creates **no** session; the user then
  signs in with the new password.
- Invalid/expired/revoked/unknown tokens get the same generic 400; a used
  token answers 409. Audit: `auth.password_reset_completed` (user-attributed,
  no token).

## UI

- `/login` — public sign-in form (`src/app/login/page.tsx` +
  `src/components/auth/login-form.tsx`). `next` is accepted only as a local
  absolute path, never an open redirect; success navigates to it after the
  API sets the HttpOnly cookie. The landing hero carries a "Sign in" link.
- Workspace **Account** tab (`src/components/app/account.tsx`) — current
  password + new password/confirm, sign-out button, and a success state that
  sends the user to `/login` after all sessions are revoked.
- `/reset/[token]` — public reset page (`src/app/reset/[token]/page.tsx` +
  `src/components/auth/reset-password.tsx`) with new/confirm password, success
  state, and a `/login` link. It renders the token from the URL; no session is
  created.
- Team panel **Password reset** section (`src/components/app/team.tsx`) —
  admin enters the colleague's email and receives the one-time
  `/reset/<token>` link once. It expires in 30 minutes and is never stored raw.
  The dev-open demo has no real account, so this section shows the service's
  fail-closed 401 there.

All three new UI writer files follow the status-message law (StatusLine for
success, AlertLine for failures) and are pinned in `tests/status.test.ts`.
The Account tab is included in the product tab loop, WCAG 2.2 reflow loop and
dark theme axe tour.

## Not built / open

- No email delivery: an admin must deliver the token/url out-of-band.
- No self-service "forgot password" request (an admin must issue it).
- No MFA/SSO. Active sessions can be listed and other sessions revoked from the
  Account tab (`docs/SESSION_MANAGEMENT.md`); there are no device/browser labels
  or IP display and no new-session notification.

## Evidence

- `apps/web/tests/account-security.test.ts` — **10 tests / 78 assertions**
  against a temp Prisma SQLite DB: unauthenticated refusal; current-password
  check; weak/email/repeated-password policy; successful change revokes all
  sessions and audits without secrets; reset issuance hash/TTL/session
  revocation/audit; non-admin 403; admin-on-owner 403; owner-on-owner allowed;
  cross-org and unknown targets 404; reissue revokes old token; reset
  acceptance updates hash, revokes sessions, audits; replay 409; expired,
  malformed and unknown tokens 400; weak password does not burn the token;
  thin route wiring.
- `apps/web/e2e-auth/auth.spec.ts` — **18 tests passed** (auth-enforced
  production build, 2026-12-28): two API-level password cases (change/reset),
  two new browser cases (login page → Account tab with axe scan; public reset
  page with axe scan → login page → Account tab), plus the existing invitation
  browser flow and HTTP boundary tests.
- Full web suite after this pass: **720 tests / 42 files / 11 981 assertions**,
  0 fail. API unchanged at 600. Affected main browser suites (product, team,
  WCAG 2.2 reflow, theme/dark axe) **43 passed**.

This is engineering evidence, not a security certification or penetration
test.
