# INCIDENT_REPORTING — patient-safety and security incident handling

**Document ID:** CLIN-INC-001
**Version:** 1.0
**Date:** 2026-12-27

**Canonical clinical source:** `docs/clinical/INCIDENT_MANAGEMENT.md`.
**Security incidents:** `docs/INCIDENT_RESPONSE_PLAN.md` (to be created — see below).

---

## 1. What to report

Any of the following, without waiting to be sure:

- A wrong or missing safety verdict (missed interaction, contraindication,
  duplicate, dose breach; a "pass" for a patient outside the validated
  population).
- A medication plan issued to the wrong patient / organisation.
- A sign of unauthorised access to patient data.
- A rule whose source cannot be traced.
- Any harm or near-miss related to use of the product.

## 2. Immediate steps (engineering)

1. **Contain** — do not delete records; preserve the prescription id, verdict,
   rule ids and the data snapshot id (`snapshot_id`) involved.
2. **Record** — capture what was shown, the declared context, the inputs, the
   app version / commit, and time.
3. **Stop unsafe output** — where a fail-closed control is implicated, disable
   the affected function (feature flag / revert) before investigating further.
4. **Route to a qualified human** — a patient-safety incident belongs to a
   clinical lead; the repository's engineering function cannot adjudicate harm.

## 3. Evidence the system can provide

- `Prescription`/verdict rows and the persisted queue, plus `AuditEvent` rows for
  actions.
- `data/sources.json` + `data/dataset_approval.json` + the dataset manifest for
  the rule provenance.
- The parity corpus version and the test evidence at the commit.

## 4. Honest status

- There is **no production deployment, no monitoring, no on-call rota, and no
  incident that has been reported or investigated**. No incident log exists.
- The clinical incident process is a preparation artefact written before any
  operation; it has never been exercised.
- Security-incident response is not yet documented at the mandated path
  (`docs/INCIDENT_RESPONSE_PLAN.md`); `docs/clinical/INCIDENT_MANAGEMENT.md`
  covers the clinical side.

## 5. Governance

Any decision to notify a regulator, a patient or a data-protection authority is a
qualified human decision — not an engineering one.
