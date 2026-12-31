# MEDICATION HISTORY — a patient's therapy plans and dose counts (P5-29)

**Document ID:** WORK-HIST-001
**Date:** 2026-12-31
**Status:** API implemented and tested; **no Patients-panel card** (API only).

> **What this is.** `GET /api/patients/history?patientId=…` returns the patient's
> therapy plans — active, completed and archived, newest first — with each
> plan's medicines and the dose counts recorded against each medicine. It is
> read-only: nothing here starts, stops or changes a plan. A dose count is what
> the `Dose` rows say, not an adherence percentage.

## API

| Method + path | Capability | Query | Returns |
|---|---|---|---|
| `GET /api/patients/history` | `clinical_write` | `patientId` | `{ patientId, plans[], totals{plans, medications, doses} }` |

- `plans[]`: `planId, status, label, createdAt, prescriptionId, medications[]`
  (up to 100 plans, newest first; medicines ordered by brand).
- `medications[]`: `medicationId, brand, molecule, atcClass, doseMg,
  frequencyCode, times[] (parsed HH:MM; malformed JSON → []), durationDays,
  instructions, doseCounts{ total, taken, skipped, missed, pending }`.

## Rules (implemented, tested)

- Organisation-scoped from the principal; a foreign or missing patient is one
  404; clinical roles only (viewer 403); missing `patientId` 400.
- Dose counts are aggregated from the `Dose` rows per medicine (`groupBy`
  medicationId + status); a patient with no plans gets `plans: []` and zero
  totals, not an error.
- `times` parses the stored JSON array of `HH:MM` strings; malformed JSON or
  non-string entries are dropped rather than thrown.

## Not built

- No Patients-panel card (API only).
- No adherence percentage, streak or trend calculation in this view (the
  adherence layer has its own numbers; this endpoint does not restate them).
- No pagination beyond the 100-plan cap; no filtering by date range or molecule.
- No export (CSV/JSON) of the history.
