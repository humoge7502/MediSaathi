# APPROVAL RECORDS — receipt per resolved review field (P5-30)

**Document ID:** WORK-APR-001
**Date:** 2026-12-31
**Status:** implemented and tested (write inside `resolveQueueField`, read API
`GET /api/approvals`). **A receipt, not a signature.**

> **What this is.** Every time a clinician resolves a confirm-queue field
> (`confirmed` or `rejected`), one `ApprovalRecord` is written **in the same
> transaction** as the `ConfirmQueueItem` update and the `QueueTransition` row.
> The record names the decision, the actor, the time and the note, and carries a
> SHA-256 `recordHash` over that tuple (receipt v1).
>
> It is **tamper-evident, not a cryptographic signature**: no key material
> exists here, and anyone with database write access can write a row — the same
> boundary `docs/AUDIT_INTEGRITY.md` states for the audit chain.

## Receipt format (v1)

`recordHash = sha256( JSON.stringify([ "medisaathi-approval-v1", prescriptionId,
fieldIndex, decision, actorId ?? "", decidedAt.toISOString(), note ]) )`

Field order is the contract. Changing any of the tuple breaks verification.

## API

| Method + path | Capability | Query | Returns |
|---|---|---|---|
| `GET /api/approvals` | `read` | `prescriptionId` | `{ prescriptionId, records[], allValid }` |

`records[]`: `id, prescriptionId, fieldIndex, decision, actorId, actorLabel,
note, decidedAt, recordHash, receiptValid`. Records are filtered by the
caller's organisation and ordered oldest first; every record for the
prescription is returned (no page clamp) and `allValid` covers all of them.

## Rules (implemented, tested)

- Written in the same `db.$transaction` as the resolution — no resolution
  without its receipt, no receipt without a resolution. A replay (item already
  terminal) writes **no** second record.
- Organisation comes from the prescription's patient; an unowned legacy
  prescription records a null organisation and is visible to no organisation.
- The note stored in the receipt is the same string written to the transition
  (default `human resolved the queued field`).
- Verification recomputes the hash of the stored tuple; a tampered row reports
  `receiptValid: false` and `allValid: false` without throwing.

## Not built

- No cryptographic signature (no keys, no PKI).
- No UI; no export of approval records; no list across prescriptions (one
  prescription per call).
- Records are not on the audit hash chain; the two are independent receipts.
