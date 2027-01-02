# Security Policy

MediSaathi is a development-stage medication-safety and care-coordination project.
It is **not certified** against any security standard, has no independent
penetration test, and is **not ready for external pilot deployment**. See
`docs/RELEASE_READINESS.md`. Passing the test suite is engineering evidence; it
is not security certification, clinical validation or regulatory approval.

## What holds patient data

- **`apps/web`** (Next.js) is the product tier. It stores patient names, ages,
  declared contexts, prescriptions, medication plans, dose events and caregiver
  links in the Prisma/SQLite database. Treat these as sensitive healthcare data.
- **`apps/api`** (FastAPI) is a separate verification service. Every route
  except `/healthz` and `/readyz` (and CORS preflight) requires
  `Authorization: Bearer <MEDISAATHI_API_KEY>`; the key is at least 32
  characters and an unset or short key fails closed (503). This is one shared
  service credential, not per-user identity or authorisation.
  `MEDISAATHI_API_AUTH_DEV_OPEN=1` is only for local tests/tools. Compose still
  binds it to loopback (`127.0.0.1:8000:8000`) and the web app does not call
  it; do not expose it directly. A real deployment needs TLS termination and
  its own deployment review.
- Test fixtures use synthetic patients. Never commit real patient data, real
  credentials or production secrets.

## Authentication and access control

- The web tier enforces authentication by default (`SEC-001`). Non-public API
  routes call `guardWith(capability)`; the public-route allowlist is exact and
  static route-coverage tests fail if a new route is unguarded.
- The FastAPI tier requires a shared bearer service key
  (`MEDISAATHI_API_KEY`, at least 32 characters, constant-time comparison,
  never logged) on every route except `/healthz` and `/readyz` (and CORS
  preflight). Unset or short fails closed with 503.
  `MEDISAATHI_API_AUTH_DEV_OPEN=1` is an explicit local/test escape and must
  never be set in a deployment. This is service authentication, not per-user
  API identity or roles.
- Roles are **provisional** least-privilege capabilities (`read`,
  `care_write`, `clinical_write`, `admin`). Their professional-scope approval
  is open in `docs/HUMAN_REQUIRED_DECISIONS.md` (HRD-18).
- Sessions use HttpOnly, SameSite=Lax cookies; tokens are stored hashed;
  expiry, idle timeout, per-token/per-user revocation, logout, password change,
  admin-issued reset, role change and deactivation invalidate sessions.
  Password hashes use scrypt.
- `MEDISAATHI_AUTH_DEV_OPEN=1` is a local/demo opt-out that serves an anonymous
  owner principal. Setting it in a deployment is an incident, not a mode.
- Patient access is via `scopeFor(principal)` and an organisation-scoped
  selected-patient record. Foreign and missing object IDs are refused with the
  same response where required. SQLite has no row-level security; access
  depends on the application predicates and their tests.

## CSRF and mutations

- Mutating requests with a mismatched `Origin` are rejected before the handler.
- A **cookie-authenticated** mutation also needs browser evidence: an `Origin`
  matching `Host`, or `Sec-Fetch-Site: same-origin` or `none`. `same-site` is
  not trusted. A request carrying the session cookie with neither signal is
  rejected (`P3-17`).
- Cookie-less non-browser calls (for example a public login POST) are still
  allowed without `Origin`. A non-browser client that authenticates with the
  session cookie **must send `Origin: <same-origin>`** (or equivalent browser
  metadata) on mutations.
- There is no separate CSRF-token endpoint/path. Do not assume the API is
  token-less; that old description no longer applies to the web tier.

## Other implemented controls

- Rate limiting: per-client read/write buckets, a dedicated login bucket, and
  a per-code bucket for caregiver bearer requests. An optional SQLite-backed
  shared store works across workers on the same host; cross-host sharing and
  persistent account lockout are not implemented.
- Caregiver codes are 26-symbol CSPRNG bearer credentials (~128.9 bits),
  accepted only via `Authorization: Bearer`; query-string codes are refused.
  Legacy six-symbol codes are retired and hidden; affected links must be
  reissued.
- Audit: new web audit rows are per-organisation SHA-256 hash chains with a
  committed head and an admin verification endpoint. Legacy rows remain
  unhashed. Chain and head share the SQLite database, so a full database
  administrator can rewrite both; append is best-effort under database failure.
- Browser protections include a per-request nonce CSP with `strict-dynamic` for
  scripts, frame denial, and `nosniff`/referrer controls. See
  `docs/SECURITY_ARCHITECTURE.md` for the current control inventory.

## Known gaps

- No encryption at rest or application-level field encryption/key management.
- No scheduled, encrypted, off-host backup or real-data restore drill; helper
  tooling and runbook exist, but an operator must establish the schedule and
  RPO/RTO.
- No MFA/SSO, per-patient staff assignment, central security monitoring,
  alerting or immutable external audit anchor.
- The role/capability policy is unapproved (HRD-18), and there is no SQLite
  row-level security.
- Existing legacy unclaimed prescriptions and retired short caregiver codes
  require operator-led attribution/reissue.
- API service authentication is a single shared bearer key: there is no
  per-user API identity or authorisation, key rotation/expiry, mTLS, or TLS
  termination in the application.

## Security testing and reporting

CI runs the Python API suite and security middleware tests, web unit/route
tests, lint/typecheck/build, auth-enforced HTTP and browser E2E, secret
scanning, dependency review and container smoke tests. See
`docs/SECURITY_TEST_REPORT.md` for what is covered and what is not. Report a
suspected vulnerability through GitHub's private security advisory or directly
to the maintainer; do not open a public issue with patient data or an exploit.
This is not a production security SLA.
