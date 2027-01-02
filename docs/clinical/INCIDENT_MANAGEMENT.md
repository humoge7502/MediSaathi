# Incident Management and Vigilance

**Document ID:** CLIN-007
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` · `HUMAN_APPROVAL_REQUIRED`
**Date:** 2026-12-26

> **No incident process operates.** No incident has been reported because no device
> has been placed on the market and no real patient data is in use. This document
> specifies the process that must exist *before* the first clinical deployment, and
> records that it does not exist yet.

---

## 1. Why this cannot be written after deployment

Vigilance obligations run on **statutory clocks measured in days**. The EU
framework requires reporting of serious incidents within 15 days of becoming
aware, and within 2 days where there is a threat to life. A process written after
the first incident has already missed the clock.

The practical consequence: incident management is a **pre-launch** deliverable, not
an operational maturity item.

---

## 2. Incident classification

| Class | Definition | Clock | Owner |
|---|---|---|---|
| **I-1 — Death or serious deterioration** | Death, life-threatening injury, permanent impairment, or a serious public-health threat, suspected to be associated with the software | Reportable within the statutory window of the market (≤15 days; ≤2 days for threat to life) | Clinical Safety Officer → Regulatory |
| **I-2 — Use error with potential for harm** | A user could have been led to a harmful action; no harm occurred | Internal CAPA within 5 working days; reportability assessed | Clinical Safety Officer |
| **I-3 — Safety-plane false negative** | A finding that should have been produced was not | CAPA within 5 working days; all affected releases assessed | Clinical Lead |
| **I-4 — Security incident involving patient data** | Unauthorised access, disclosure, alteration or loss | Breach notification clocks per jurisdiction (72h GDPR/PDPA) | Security + DPO |
| **I-5 — Availability incident** | The service is unavailable in a clinical setting | Depends on contractual SLA; clinical impact assessed | Engineering |
| **I-6 — Data integrity incident** | Corpus corruption, wrong version deployed, hash mismatch | Immediate; release blocked | Engineering + Quality |

### 2.1 The classification that is easiest to get wrong

**I-3 is not a bug report.** A false negative in a safety checker means a clinician
was told nothing when they should have been told something — and therefore
proceeded. It must be treated with the same severity as a wrong finding, not
triaged as a missing feature.

---

## 3. Detection sources

| Source | Mechanism | Exists? |
|---|---|---|
| User complaint | Support channel → triage | **No channel exists** |
| Confirm-queue anomaly | Rejection rate by medicine exceeding 3× corpus mean | **No telemetry alerting** |
| Refusal-rate shift | Sustained rise in refusals signals corpus or extraction drift | **No alerting** |
| Copilot citation failure | Evaluation harness failure blocks release | **Partial** — harness exists, no alerting |
| Corpus hash mismatch | `data/manifest.json` gate | **Yes** — enforced |
| Security monitoring | Intrusion or anomaly detection | **No** |
| Post-market literature | New interaction evidence not yet in corpus | **No process** |

**Only one detection source works today: the corpus hash gate.** Everything else
depends on someone noticing.

---

## 4. Incident lifecycle

| Stage | Required record | Max elapsed |
|---|---|---|
| 1. Detect and log | Incident ID, time, reporter, initial description | Immediately |
| 2. Triage and classify | Class I-1..I-6, severity, affected releases | 24 hours |
| 3. Contain | Is the affected function disabled? Is a hotfix deployed? Who was notified? | Per class clock |
| 4. Assess reportability | Which regulator, which clock, decision recorded either way | Within the statutory window |
| 5. Investigate | Root cause (5-Why/fault tree), contributing factors | 5–30 days by class |
| 6. Correct | The fix; the linked commit; the test that proves it | Per CAPA |
| 7. Notify affected parties | Customers, patients where applicable, regulator | Per obligation |
| 8. Close | CAPA closed; risk file updated; effectiveness check scheduled | — |

### 4.1 The step most often skipped

**Step 4 — recording the reportability decision even when the answer is "not
reportable".** A file that shows only the incidents that were reported cannot
demonstrate that the ones not reported were assessed. The decision and its
rationale must be recorded either way.

---

## 5. Regulatory reporting map

Exact obligations depend on the classification still pending in
`docs/regulatory/`. What is known:

| Jurisdiction | Trigger | Clock | Route | Confirmed? |
|---|---|---|---|---|
| India (CDSCO) | Serious adverse event associated with a device | To be confirmed with consultant | To be confirmed | **No** |
| EU (MDR) | Serious incident; threat to life | 15 days / 2 days | Competent authority; vigilance via EUDAMED | **No** — instrument not verified this session |
| UK (MHRA) | Serious incident | To be confirmed | MHRA | **No** |
| US (FDA) | Death or serious injury; malfunction likely to cause harm | MDR timeframes | MedWatch / eMDR | **No** |
| Singapore (HSA) | To be confirmed | To be confirmed | HSA | **No** |

**No row is confirmed.** Each requires a regulatory professional and a verified
source. The table exists so the gap is visible rather than assumed.

---

## 6. Security incident handling

Security and clinical safety incidents are not the same process, but they
intersect: a cross-tenant exposure (H-06) is both a privacy breach and a
potential clinical event if a clinician acted on another patient's data.

| Stage | Action | Exists? |
|---|---|---|
| Detection | Monitoring, anomaly alerting | **No** |
| Containment | Revoke sessions (`revokeUserSessions`), rotate credentials, isolate tenant | **Partial** — revocation implemented |
| Assessment | Which patients, what data, what was accessed | **No** — no read-access logging |
| Notification | DPO, affected tenants, regulator per clock | **No process** |
| Remediation | Fix, regression test, deployment | Engineering capable |
| Post-incident | CAPA, risk file update, control change | **No process** |

**The critical missing capability is step 3.** Without read-access logging
(SEC-009), the company cannot answer "which patients were affected" — which is the
first question every regulator and every affected customer asks. This makes
breach notification impossible to perform correctly, not merely slow.

---

## 7. What must exist before first clinical deployment

| Requirement | State |
|---|---|
| Named Clinical Safety Officer | **No** |
| Complaint intake channel | **No** |
| Incident log (controlled record) | **No** |
| Triage and classification procedure | This document |
| Reportability decision record | **No** |
| Regulator contact and route per market | **No** |
| Read-access logging (to scope a breach) | **No** |
| On-call and escalation rota | **No** |
| Customer notification templates | **No** |
| CAPA linkage | **Procedure designed, not operating** |

---

## 8. Honest summary

| Question | Answer |
|---|---|
| Is there an incident process in operation? | **No** |
| Has any incident been recorded? | **No** — no deployment has occurred |
| Can the company meet a 72-hour breach clock today? | **No** — it could not determine scope |
| Can it meet a 15-day vigilance clock? | **No** — no officer, log, or regulator route |
| Is the classification needed to know which clock applies settled? | **No** |

Every one of these becomes a launch blocker. They are recorded here rather than
discovered later because a vigilance failure is not recoverable by apology — it is
a regulatory offence in every market assessed.
