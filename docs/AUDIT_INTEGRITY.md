# AUDIT_INTEGRITY.md — tamper-evident audit chains

**Document ID:** SEC-AUDIT-001
**Date:** 2026-12-30
**Status:** implemented and tested engineering control; not a compliance certification
**Code:** `apps/web/src/lib/audit-chain.ts`, `apps/web/prisma/schema.prisma`

## 1. What was added

The web tier's `AuditLog` now has, for every **new** entry:

- `chainId` — the organisation id, or `__system__` for events with no
  organisation (for example an unknown-email failed sign-in);
- `seq` — a per-chain monotonically increasing integer starting at 1;
- `prevHash` — the preceding entry's `entryHash` (NULL for sequence 1);
- `entryHash` — a SHA-256 hash over a fixed, domain-separated payload.

`AuditChainHead` stores the committed tail `(seq, headHash)` for each chain. The
entry and head are written in one Prisma transaction, so a committed entry has a
committed head.

All application audit writes go through `audit()` in
`apps/web/src/lib/api-helpers.ts`, which now calls `appendAuditEntry()`. The
only direct `AuditLog` create in that path is the transaction inside the chain
writer itself.

## 2. Hash construction

The hash input is a JSON array in this fixed order:

```
["medisaathi.audit.v1", chainId, seq, prevHash, id, organizationId,
 actorId, action, metaJson, createdAt]
```

- `createdAt` is the UTC ISO-8601 string of the timestamp stored on the row.
- `metaJson` is the exact stored JSON string, so verification does not depend on
  re-serialising an object.
- SHA-256 produces the 64-hex-character `entryHash`.
- Changing any covered field, reordering links, deleting a middle entry,
  inserting an unsigned row into the chain, or truncating the tail is reported
  by `verifyAuditChain`.

## 3. Read and verification APIs

Existing admin-only, organisation-scoped read/export APIs remain unchanged in
access policy. Each returned event now includes:

```json
"chain": {
  "chainId": "org_...",
  "seq": 3,
  "prevHash": "...",
  "entryHash": "..."
}
```

Legacy rows return `chain: null`.

New endpoint:

```
GET /api/audit/verify
```

- Requires the `admin` capability and derives the chain from the authenticated
  principal's organisation; there is no organisation-id input.
- Returns structural results only: `chainId`, `hasChain`, `valid`, `entries`,
  `unhashedEntries`, `headSeq`, `computedSeq`, `headHash`, `computedHash`, and
  `problems` (`missing_head`, `missing_entries`, `sequence_gap`,
  `prev_hash_mismatch`, `entry_hash_mismatch`, `head_mismatch`,
  `unhashed_entries`). It never returns audit metadata or another tenant's rows.
- `hasChain: false` with `valid: true` means no hashed chain exists yet. It is
  absence of evidence, not proof of integrity.
- A corrupt or tampered chain returns `200` with `valid: false` and problem
  codes. It is a verification result, not a request failure.

## 4. Legacy rows and the system chain

Rows written before this control have `seq = NULL`, `entryHash = NULL`, and the
schema default `chainId = "__system__"`. They are preserved and stay readable;
they are not presented as verified. The public read/export view marks them
`chain: null`.

Events with no organisation use the `__system__` chain. Organisation admins
cannot read that chain through the org-scoped endpoint. A system chain can
contain legacy unhashed rows and will then report `unhashed_entries`; that is the
honest result, not a failure that should be hidden.

## 5. What this does not prove

- **No external anchor.** The chain rows and head are in the same SQLite
  database. An actor with full database write access can delete or recompute the
  entire chain and head. This detects tampering by someone who edits or deletes
  only part of the data; it does not prevent a full rewrite.
- **No automatic monitoring.** Verification is on demand. There is no scheduler,
  alert, WORM storage, or external notary. A deployment needing stronger
  integrity must copy/notarise the head outside the database and alert on
  verification failure; that is an operations/governance decision.
- **Best-effort append.** `appendAuditEntry` retries local serialization and
  bounded transaction conflicts, but returns `null` if the append still fails,
  matching the existing contract that an audit failure must not break a clinical
  request. A failed append is not represented as a hashed event. Durable audit
  delivery under database outage requires a separate outbox/queue design.
- **No new privacy guarantee.** Chain metadata covers existing audit metadata;
  it does not add patient data or render stored audit metadata less sensitive.
  Verification responses contain structural findings only.

This is an engineering control, not a security certification, legal compliance
claim, or substitute for access control and backup security.

## 6. Database change and deployment

The change is additive:

- `AuditLog.chainId String @default("__system__")`
- nullable `AuditLog.seq`, `prevHash`, `entryHash`
- unique `(chainId, seq)` (SQLite permits multiple NULL sequence values, so
  existing rows coexist)
- new `AuditChainHead(chainId, seq, headHash, updatedAt)` table

The repository uses Prisma `db push` (no migrations directory). Run the normal
`bun run db:push` / deploy schema step **after** generating the Prisma client for
this schema. No existing audit row is rewritten, backfilled, or deleted. A
populated-database migration has not been rehearsed in this pass; record the
schema diff and verify audit count before/after in the deployment drill.

## 7. Automated evidence

`apps/web/tests/audit-chain.test.ts` (8 tests / 86 assertions) covers:

- per-organisation chain creation and legacy rows remaining unhashed;
- the central `audit()` helper and attribution carried through the read service;
- content tamper and head tamper detection;
- deleted middle link and truncated tail detection;
- unsigned row insertion into an organisation chain;
- twelve concurrent local appends producing contiguous sequences and a valid
  chain;
- an empty chain reported as absent (`hasChain: false`);
- the admin verify route returning only structural findings for the caller's
  organisation.

It does not test multi-process contention, a real restored backup, external
anchoring, alerting, or an authenticated HTTP role boundary for the new route.
The route is covered by the existing static `guardWith()` route-coverage gate;
the org admin service is tested for 403 on a clinician.

## 8. Human decisions still open

No clinical, legal, or regulatory decision is made by this control. Deployment
owners still need to choose whether and where to anchor chain heads outside the
database, set verification cadence and alert ownership, and define incident
response for a verification failure. Those are recorded as operations/security
follow-ups in `docs/MASTER_EXECUTION_TRACKER.md`; they are not claimed complete.
