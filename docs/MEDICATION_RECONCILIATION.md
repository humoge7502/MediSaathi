# MEDICATION RECONCILIATION — patient-reported medicines and the text comparison (P5-27)

**Document ID:** WORK-REC-001
**Date:** 2026-12-31
**Status:** API and the **Medication reconciliation card in the Patients panel** (P5-32) implemented and tested.

> **What this is.** A patient's *reported* medicines — what the patient, a
> caregiver or a clinician says they actually take — and a read-only summary
> comparing those names with the **active** plan's medicines. The comparison is
> a text match on brand or molecule strings. It makes **no clinical judgement**,
> **changes no plan**, and a "match" is not a claim that two products are
> interchangeable.

## API

| Method + path | Capability | Body / query |
|---|---|---|
| `GET /api/reconciliation?patientId=…` | `clinical_write` | `{ patientId, reported[], onPlanNotReported[], counts{reported, matched, unmatchedReported, onPlanNotReported, activePlanMedications} }` |
| `POST /api/reconciliation` | `clinical_write` | `{ patientId, name, doseText?, frequencyText?, source? }` → `{ reported }` |
| `POST /api/reconciliation/remove` | `clinical_write` | `{ id }` → `{ reportedId, patientId, removedAt }` |

`reported[]` items: `id, name, doseText, frequencyText, source
(patient_report | caregiver_report | clinician_note), recordedById,
recordedByRole, createdAt, matchedMedicationId | null`.

## Rules (implemented, tested)

- Organisation-scoped from the principal; a foreign or missing patient /
  reported item is one 404. Clinical roles only (viewer 403).
- `name` trimmed, 1..120 chars, no control characters; `doseText` /
  `frequencyText` ≤ 60 chars; unknown `source` 400.
- Matching: a reported name matches a plan medicine when its lower-cased text
  contains the medicine's `molecule` or `brand` (each at least 3 characters),
  whitespace-collapsed. Only `TherapyPlan.status === "active"` medicines are in
  the comparison; a completed plan's medicines are ignored.
- `remove` is a **soft** removal (`removedAt`); the item disappears from the
  summary; a second removal is 409; the row is kept.
- Audit rows: `reconciliation.reported_added` / `reconciliation.reported_removed`
  carry `{ reportedId, patientId }` only — never the medicine name or free text.

## Not built

- The Patients-panel **Medication reconciliation** card (P5-32) lists reported medicines with their match state, offers Remove per item and an add form (name + optional dose); no dose-text editing and no `frequencyText`/`source` inputs in the card.
- No interaction or safety screening of reported medicines — the reconciliation
  is a list comparison, not a second plan.
- No reconciliation activity in the org analytics (`docs/ORG_ANALYTICS.md`), no
  history view of removed items, no edit (remove and re-add).
- No fuzzy matching (brand aliases, spellings, salt forms) beyond substring
  matching of molecule/brand.
