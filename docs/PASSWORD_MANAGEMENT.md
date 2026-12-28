# PASSWORD_MANAGEMENT.md — password change and reset

**Document ID:** SEC-PWD-001
**Date:** 2026-12-28
**Status:** backend implemented and tested; **no email delivery and no UI yet**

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

## Not built / open

- No email delivery: an admin must deliver the token/url out-of-band.
- No UI yet: there is no "Account" screen for password change, no Team-tab
  reset action and no public `/reset/[token]` page; the HTTP endpoints are the
  supported surface for now.
- No self-service "forgot password" request (an admin must issue it).
- No MFA/SSO and no per-device session list.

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
- `apps/web/e2e-auth/auth.spec.ts` — **16 tests passed** (auth-enforced
  production build, 2026-12-28), including two new HTTP cases: password change
  rejects the wrong current password, revokes the old cookie and old password;
  owner-issued reset revokes the target session, accepts the token publicly,
  and rejects the old password while the new password logs in.
- Full web suite after this pass: **720 tests / 42 files / 11 964 assertions**,
  0 fail. API unchanged at 600.

This is engineering evidence, not a security certification or penetration
test.
