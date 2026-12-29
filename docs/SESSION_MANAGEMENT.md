# SESSION_MANAGEMENT — active sessions and revoking other devices

**Document ID:** SEC-SESSION-001
**Date:** 2026-12-29
**Status:** implemented and tested; no device/browser labels, IP addresses,
push/email notification or MFA/SSO.

## What a signed-in user can do

- See their own **active sessions** with `createdAt`, `lastSeenAt` and
  `expiresAt`; the current session is marked.
- Revoke one other active session, or sign out **all other** active sessions.
  The current session stays alive through this API; ending it is the existing
  Sign out route (`POST /api/auth/logout`).

No token hash, raw session token or other user's session is returned. There is
no device name, browser fingerprint or IP display in this build.

## Routes

| Route | Method | Notes |
|---|---|---|
| `/api/account/sessions` | GET | `guardWith("read")`; the service requires a real authenticated principal and verifies the raw `medisaathi_session` cookie resolves to a live, owned, non-disabled session. Returns `{ sessions: [{ id, current, createdAt, lastSeenAt, expiresAt }] }`. Only active (unrevoked, unexpired, inside the idle window) sessions are included. |
| `/api/account/sessions/revoke` | POST | Body `{ sessionId }` for one other session or `{ allOthers: true }` for every other live session. `guardWith("read")` plus the same live-cookie verification. The current session answers 409 if targeted via `sessionId`; foreign/missing ids answer 404; invalid input 400. |

`src/lib/session-management.ts` owns the checks. A foreign org/user's session is
never visible or revocable. `allOthers` keeps the current session and does not
touch another user's rows. The session actions are audited as
`account.session_revoked` (session id only) and
`account.other_sessions_revoked` (count), both with `{organizationId, actorId}`;
no token or credential enters audit metadata.

## UI

The workspace **Account** tab (`src/components/app/account.tsx`) has an **Active
sessions** section. While loading it shows `SkeletonRows` (not prose) inside an
`aria-busy` wrapper. A signed-in user sees Current session / Other session,
Started and last-active timestamps, the expiry date, a per-row **Revoke** button
on other sessions, and **Sign out other sessions** when another session exists.
The dev-open anonymous demo has no account: the API's 401 becomes the message
"Sign in to view or revoke active sessions." Success goes through the existing
StatusLine and failures through AlertLine; no new live region was added.
Changing the password still revokes every session and clears the displayed
list.

## Tests and evidence

- `apps/web/tests/session-management.test.ts` — **4 tests / 34 assertions**
  against a temp Prisma SQLite DB: authenticated/current-token verification;
  own-user only listing, current marking, credential-free fields; active-only
  filtering (revoked, expired and idle excluded); self-target 409; other-session
  revocation and foreign/missing 404; `allOthers` keeping current and not
  touching another user's session; audit attribution.
- Auth e2e `apps/web/e2e-auth/auth.spec.ts` (18 tests) extends the existing
  owner test over real HTTP: session list, no `tokenHash`, one-session revoke,
  `allOthers` revoke, current-session 409, and token replay refusal. The
  Account-tab browser test asserts the Active sessions heading and Current
  session row.
- Local product/WCAG 2.2/theme browser suites passed (43 tests). Full web suite
  after this change: **759 tests / 48 files / 12 272 assertions**, 0 fail; API
  unchanged at 600. `bun run typecheck`, `bun run lint`, `next build` pass; auth
  e2e **18/18**.

## Threats and limits

This improves T5 (stolen/expired/revoked session replay): a user can see and end
other sessions without changing the password. It does not add MFA/SSO, device
labels, per-session IP/browser display, new-session notifications or an
administrator view of another user's sessions. Password change and staff
deactivation still revoke sessions server-side. A stolen current cookie remains
a risk until the user signs out or changes the password; the current-session
protection in the manage API is deliberate.
