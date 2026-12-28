# INCIDENT_RESPONSE_PLAN — security incidents

**Document ID:** SEC-IR-001
**Version:** 1.0
**Date:** 2026-12-27
**Status:** preparation document; **never exercised; no monitoring or on-call exists**

> Not a certified incident-response plan. It states what someone responding to a
> security incident in MediSaathi should do, and what the product can and cannot
> tell them today. Legal/regulatory notification decisions are human decisions.

## 1. What counts as a security incident

- Unauthorised access to, or disclosure of, patient data.
- Session theft, forged session, or an authentication bypass.
- Cross-tenant or cross-patient exposure.
- Leaked secret / API key; secret committed to the repository.
- Compromised dependency or container image.
- Abuse of the authenticated `/api/evals` admin run route (cost/availability; see `docs/THREAT_MODEL.md` T14).
- Loss or corruption of data (also see `docs/BACKUP_AND_RECOVERY.md`).

## 2. Detect

Today: **only manual discovery** — CI (`gitleaks`, `bun audit`, `pip-audit`,
dependency review), audit rows in SQLite (`AuditEvent`), and user reports. There
is **no centralised logging, alerting or SIEM**, and no intrusion detection.

## 3. Immediate steps

1. **Contain** — revoke sessions (`revokeUserSessions`), rotate the leaked
   secret/credential, disable the affected route or flag; do not delete logs or
   rows.
2. **Preserve evidence** — copy the SQLite database files and application logs
   *before* modifying them; record the commit/version, time, and what was
   observed.
3. **Assess scope** — which organisation(s), patient(s), data types; whether
   authentication was bypassed; duration.
4. **Notify a qualified human** — the founder is the only current authority.
   Whether to notify a regulator, a data-protection authority or a patient is a
   decision for counsel, not engineering (`docs/HUMAN_REQUIRED_DECISIONS.md`).
5. **Remediate** — fix, add a regression test, and record what changed.

## 4. Secret exposure

If a secret reached Git: rotate it immediately; removing it from the working tree
is not enough (history retains it). This repository's CI runs gitleaks; a hit is
a build failure.

## 5. Honest gaps

- **No incident has ever been reported or investigated**; this plan is untested.
- No roles/rotation for response; no out-of-hours contact; no backup to recover
  from (see BACKUP_AND_RECOVERY).
- No monitoring means a breach could go undetected.
- Encryption at rest is absent, so a stolen database file is readable.
- No DPO / incident-response owner is appointed.

## 6. Related

`docs/INCIDENT_REPORTING.md` (clinical/patient-safety incidents),
`docs/ACCESS_CONTROL_MATRIX.md`, `docs/SECURITY_TEST_REPORT.md`.
