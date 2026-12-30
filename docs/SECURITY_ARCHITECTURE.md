# SECURITY_ARCHITECTURE — pointer to the canonical document

**Document ID:** SEC-PTR-001
**Date:** 2026-12-27

**The canonical security architecture and control-evidence matrix is
`docs/global-platform/SECURITY_ARCHITECTURE.md`.** This file exists so the
mandated path resolves; it adds nothing new and must not diverge.

Current-state companions (2026-12-27):

- `docs/THREAT_MODEL.md` — assets, adversaries, 23 threats (T1–T23) with controls and residuals.
- `docs/ACCESS_CONTROL_MATRIX.md` — authentication gate, role capabilities (implemented), tenant isolation.
- `docs/SECURITY_TEST_REPORT.md` — what is tested and what is not.
- `docs/AUDIT_INTEGRITY.md` — per-organisation tamper-evident audit chains, verification API, and limits.
- `docs/INCIDENT_RESPONSE_PLAN.md`, `docs/BACKUP_AND_RECOVERY.md`.

In one line: authentication is enforced by default on every patient-data route
(`guard()`), and since 2026-12-27 least-privilege role capabilities are enforced
(`guardWith(capability)`, provisional policy HRD-18); tenant isolation is by
`scopeFor(principal)`; **no claim of compliance, certification or a complete
security audit is made**. Known gaps: no encryption at rest, no centralised
monitoring, no scheduled/off-host/encrypted backup or real-data restore drill;
both rate limiters have an opt-in same-host SQLite shared store but no
cross-host store. The 401/403 paths are covered by unit and HTTP e2e tests
(2026-12-28). Audit rows written from 2026-12-30 have per-organisation SHA-256
chains with an admin verification endpoint; they have no external head anchor or
automatic alerting, and legacy rows remain unhashed.
The FastAPI verification tier requires a shared bearer service key
(`MEDISAATHI_API_KEY`, at least 32 characters; unset/short fails closed 503) on
every route except `/healthz` and `/readyz`. That is service authentication,
not per-user identity; the key has no rotation/expiry and there is no mTLS or
TLS termination in the application.
