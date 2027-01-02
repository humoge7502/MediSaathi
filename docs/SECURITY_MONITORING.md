# SECURITY MONITORING — the admin security digest (P3-19)

**Document ID:** SEC-MON-001
**Date:** 2026-12-31
**Status:** read-only digest API implemented and tested; **no alerting, no
notification, no dashboard**.

> **What this is.** `GET /api/audit/security?days=7` — an admin-only summary of
> the security-relevant rows already in the append-only `AuditLog` for the
> caller's organisation. It reads; it writes nothing and changes nothing.

## API

| Method + path | Capability | Query | Returns |
|---|---|---|---|
| `GET /api/audit/security` | `admin` (owner, admin) | `days` (default 7, clamped 1..90; garbage → 7) | `{ digest }` |

`digest` = `{ generatedAt, windowDays, since, total, byAction[], failedLogins{ total, distinctEmails, topEmails[] }, recent[] }`

- `byAction`: `{ action, count }` for the allow-listed actions in the window,
  count desc then action asc.
- `failedLogins`: total `auth.login_failed` rows in the window, the distinct
  email count, and the top 5 `{ email, count }` parsed from the row's
  `metaJson` (the normalised, capped email that the failed-login audit row
  carries; a corrupt `metaJson` row is counted in `total` but contributes no
  email).
- `recent`: the newest 25 security rows: `{ action, createdAt, actorId, meta,
  metaUnreadable }` — corrupt metadata is flagged rather than thrown.

## Allow-list (code, `src/lib/security-digest.ts`)

`auth.login`, `auth.login_failed`, `auth.logout`, `auth.password_changed`,
`auth.password_reset_issued`, `auth.password_reset_completed`,
`account.session_revoked`, `account.other_sessions_revoked`,
`staff.role_changed`, `staff.deactivated`, `staff.reactivated`,
`staff.invitation.created`, `staff.invitation.accepted`,
`staff.invitation.revoked`, `org.registered`.

An action not on the list belongs in the ordinary audit list (`GET /api/audit`),
not in the security view.

## Scope rules

- Organisation-scoped from the principal; other organisations' rows never
  appear. Non-admins get 403.
- Nothing in the digest is a claim that the system detects attacks: it is a
  count of what the audit trail recorded.

## Not built

- **No alerting** — no thresholds, no email/pager notification, no scheduled
  job; someone has to look.
- **No UI** — API only (the audit list/export pages exist; there is no
  "Security" screen).
- No SIEM/syslog export; no rate-limit-hit metrics in the digest (the limiter
  does not write audit rows); no IP or user-agent fields (not recorded in the
  audit row).
- `Additive`: `auth.login_failed` rows exist only for attempts with a valid
  body where the account row resolves to an organisation (unknown email rows
  have `organizationId = null` and appear in no organisation's digest).
