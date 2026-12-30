# BACKUP_AND_RECOVERY — what exists, what does not, and what a restore would take

**Document ID:** SEC-BR-001
**Version:** 1.1
**Date:** 2026-12-27
**Status:** **PARTIAL, with an automated synthetic restore drill.** A tested
SQLite online-backup/verify/restore utility and a repeatable schema/data/FK
restore drill exist (`tools/backup_sqlite.py`); there is still no scheduled
backup, no off-host copy, no encryption at rest, no retention policy, no backup
access control and no restore drill against real (production) data.

> This document is written so nobody mistakes the presence of a document for the
> presence of a backup. The honest answer to "can MediSaathi recover its data?"
> today is: a local SQLite copy can be backed up and restored by a tested
> procedure, but production recovery still depends on manual operation and a
> deployment that does not yet exist.

---

## 1. What data exists and where

| Store | Default location | Config | Contents |
|---|---|---|---|
| Product (web) database | `apps/web/db/custom.db` locally; `/app/db/custom.db` in the container on the `medisaathi-web-db` volume | `DATABASE_URL=file:../db/custom.db` (or `/app/db/custom.db`) | patients, prescriptions, verdicts, plans, doses, reminders, family links, sessions, audit rows |
| API database | `apps/medisaathi.db` (repo `apps/api/app/../../medisaathi.db`) | `MEDISAATHI_DB_PATH` | prescriptions/verdict states, confirm queue, metrics |
| Rule tables and manifests | `data/` in Git | `data/manifest.json`, `data/dataset_approval.json` | versioned, hash-pinned; recoverable from Git |
| Generated tables | `apps/api/app/safety/*.py`, `apps/web/src/lib/safety/*.generated.ts` | rebuilt by tools | recoverable from data + tools |

The two databases are **separate stores**; a restore must consider both.

## 2. What is missing

- **A backup utility and automated restore drill now exist** —
  `tools/backup_sqlite.py` (see §3). What is still missing: a schedule/job, an
  off-host copy, a retention policy (how long backups are kept is a human
  policy decision), encryption at rest, backup access control, and a restore
  drill against real data.
- **No restore procedure had ever been run on real data.** Tests exercise
  synthetic WAL databases, including the real Prisma web schema with synthetic
  records; there is no production deployment or production data set to drill.
- No off-host/offline copy; no retention policy (how long backups are kept is a
  human policy decision).
- No encryption at rest — a copied SQLite file is readable personal data.
- No backup access control. Manifest SHA-256 and SQLite integrity checks detect
  a changed file or manifest, but the manifest is not signed and is not an
  independent attestation.
- No defined RPO / RTO — these are business/clinical risk-acceptance decisions.
- WAL mode means the `.db` alone may not include recent committed data — the
  `-wal` sidecar must be considered, or the copy taken through SQLite's backup
  API.

## 3. Procedure using the utility (tested against a synthetic WAL database)

Never `cp` a live WAL database — use SQLite's online backup API, which
`tools/backup_sqlite.py` wraps:

```
# backup either store (refuses to overwrite; writes <dest>.manifest.json with sha256)
python tools/backup_sqlite.py backup apps/web/db/custom.db  backups/web-$(date +%F).db
python tools/backup_sqlite.py backup apps/medisaathi.db     backups/api-$(date +%F).db
# verify a backup (PRAGMA integrity_check + manifest sha256)
python tools/backup_sqlite.py verify backups/web-2026-12-27.db
# restore to a NEW path to rehearse; refuses to overwrite without --force
python tools/backup_sqlite.py restore backups/web-2026-12-27.db /tmp/rehearsal.db
# automated drill: backup -> verify -> restore -> compare; source is not changed
python tools/backup_sqlite.py drill apps/web/db/custom.db --report backups/web-restore-drill.json
python tools/backup_sqlite.py drill apps/medisaathi.db --report backups/api-restore-drill.json
```

`drill` takes a throwaway backup and restore under a temporary directory,
checks SQLite integrity, compares the schema hash, every table's row count and
an order-independent digest of every table's rows, and runs
`PRAGMA foreign_key_check`. It returns non-zero and writes `"ok": false` when
any check fails, including a foreign-key violation already present in the
source. It writes no row contents and refuses to overwrite an existing report.
The report is a local engineering record, not an off-host backup or a
production recovery attestation.

Restore into a running deployment: stop the service, restore to the DB path with
`--force` (the utility removes the old file and its `-wal`/`-shm` sidecars),
then run `bun run db:push` (web) / let the API ensure its schema on boot, and
verify with a read query and the smoke tests (`pytest apps/api -q`,
`bun run test`).

**The utility has 9 tests (`apps/api/tests/test_backup_sqlite.py`)**:
consistent snapshot of an open WAL DB, refuse-overwrite, verify pass, tamper
detection (sha256 / integrity), restore round-trip, forced restore,
missing-backup, a healthy schema/data restore drill, and detection of a
foreign-key violation. A web test
(`apps/web/tests/backup-restore.test.ts`, 2 tests / 25 assertions) runs the
drill against the actual Prisma schema with synthetic records and then reads
the restored copy through the Prisma client. It has **not** been run against
real production data — there is no production deployment.

## 4. What is still missing (the next engineering/ops steps)

- A scheduled backup job and an off-host destination.
- Encryption at rest and access control on backups.
- A retention policy (a human decision) and a defined RPO/RTO.
- A restore drill against a copy of real data.
- Verification of the drill on the deployment host and evidence that a backup
  can be recovered after a host, volume or credential loss.

## 5. Status

Tool and automated synthetic restore drill implemented and tested; scheduling,
off-host copy, encryption, backup access control, retention, RPO/RTO and a
real-data drill are **not** in place — `docs/MASTER_EXECUTION_TRACKER.md`
(P3-5/P7-5). No production deployment exists.
