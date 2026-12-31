# NOTIFICATIONS — caregiver notification outbox with a consent gate (P5-31)

**Document ID:** WORK-NOTIF-001
**Date:** 2026-12-31
**Status:** outbox + consent gate implemented and tested; **no delivery channel
exists — nothing is ever sent.**

> **What this is.** `POST /api/notifications` evaluates whether a caregiver
> notification *could* be sent for a patient and records the decision in
> `NotificationOutbox`: **`ready`** when an active caregiver link exists and the
> patient's **latest** `caregiver_sharing` consent is `granted`, otherwise
> **`suppressed`** with a reason. The response always carries
> `delivered: false` and `deliveryEnabled: false`. A `ready` row stays unsent —
> this build has no email, SMS or push transport.

## API

| Method + path | Capability | Body / query | Returns |
|---|---|---|---|
| `GET /api/notifications?patientId=…` | `clinical_write` | — | `{ patientId, deliveryEnabled: false, notifications[], counts{ready, suppressed} }` (newest first, max 100) |
| `POST /api/notifications` | `clinical_write` | `{ patientId, kind?, caregiverLinkId? }` | `{ notification, delivered: false, deliveryEnabled: false }` |

`notifications[]`: `id, patientId, kind (follow_up_due), status (ready |
suppressed), reason (no_active_caregiver | no_granted_consent), caregiverLinkId,
caregiverName, consentRecordId, createdById, createdByRole, createdAt`.

## Gate order (implemented, tested)

1. Patient must be in the caller's organisation (404 otherwise).
2. Caregiver link: the given `caregiverLinkId` (must belong to the patient,
   404 otherwise) or the latest **active** (`revokedAt` null) link. None, or a
   revoked link → `suppressed` / `no_active_caregiver`.
3. Consent: the latest `ConsentRecord` of type `caregiver_sharing` for the
   patient. Missing or not `granted` → `suppressed` / `no_granted_consent`
   (`consentRecordId` still names the record that was read, when one exists).
4. Otherwise `ready` with `consentRecordId` = the granted record.
5. Audit `notification.outbox_recorded` carries `{notificationId, patientId,
   kind, status}` only — never the caregiver's name.

A withdrawal recorded later (a newer `withdrawn` row) suppresses the next
attempt: the gate reads the **latest** consent record, not any granted one.

## Not built

- **No delivery**: no email/SMS/push transport; `ready` rows are never sent and
  no `deliveredAt` column exists.
- No UI, no retries, no scheduling; one kind (`follow_up_due`) only.
- No consent enforcement elsewhere in the product — this gate is the only
  place a `caregiver_sharing` record is consulted.
