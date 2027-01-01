# FOLLOW-UPS — patient follow-up workflow (P5-20)

**Document ID:** WORK-FU-001
**Date:** 2026-12-31
**Status:** API and the **Follow-ups card in the Patients panel** (P5-21) implemented and tested.

> **What this is.** A clinician's follow-up task for a patient of their
> organisation: a reason, an optional due date, and a one-shot resolution
> (`done` or `cancelled`) with an optional outcome note. It is a coordination
> record only: **no notification is sent** (there is no email delivery in this
> build), **no workflow is gated** on a follow-up, and nothing here is a
> clinical claim.

## API

| Method + path | Capability | Body / query |
|---|---|---|
| `GET /api/follow-ups?patientId=…&status=open\|done\|cancelled` | `clinical_write` | returns `{ patientId, followUps[], counts: { open, done, cancelled } }`, newest first (max 200); `counts` cover every follow-up of the patient, independent of the status filter or the page |
| `POST /api/follow-ups` | `clinical_write` | `{ patientId, reason, dueAt? }` → `{ followUp }` |
| `POST /api/follow-ups/resolve` | `clinical_write` | `{ followUpId, status: "done" \| "cancelled", note? }` → `{ followUp }` |

## Rules (implemented, tested)

- **Organisation scope** from the principal; a foreign or missing patient /
  follow-up is one 404 (anti-oracle). Clinical roles only (viewer 403).
- `reason` is required, trimmed, 1..200 characters, no control characters;
  `note` ≤ 280 characters; neither is copied into the audit metadata.
- `dueAt` accepts `YYYY-MM-DD` (stored as 09:00 UTC that day) or an ISO
  timestamp; the year (UTC) must be 2000..2100. Invalid `dueAt` is 400.
- Status starts `open`. `resolveFollowUp` accepts only `done` / `cancelled`,
  stamps `completedAt`/`completedById`/`outcomeNote`, and a second resolution is
  **409** — the claim is an atomic `updateMany` on `status: "open"`, so a
  concurrent second resolution cannot overwrite the first. Audit rows:
  `followup.created` (`followUpId, patientId, dueAt`) and `followup.resolved`
  (`followUpId, patientId, status`).

## Not built

- The Patients-panel **Follow-ups** card (P5-21) lists the active patient's follow-ups, offers Done / Cancel per open item and an add form (reason + optional due date). No outcome-note input in the card yet.
- No due-date reminders, notifications or overdue sweep; no link from the
  Overview/Insights analytics to follow-up status.
- No edit/delete of a follow-up (append-and-resolve only).
