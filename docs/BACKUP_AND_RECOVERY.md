# BACKUP_AND_RECOVERY — what exists, what does not, and what a restore would take

**Document ID:** SEC-BR-001
**Version:** 1.0
**Date:** 2026-12-27
**Status:** **PARTIAL.** A tested SQLite online-backup/restore utility now
exists (`tools/backup_sqlite.py`, 7 tests) — but there is still no automated
or scheduled backup, no off-host copy, no encryption at rest, no retention
policy and no restore drill against real (production) data.

> This document is written so nobody mistakes the presence of a document for the
> presence of a backup. The honest answer to "can MediSaathi recover its data?"
> today is: **only if someone manually copied the SQLite files**.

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

- **A backup utility now exists** — `tools/backup_sqlite.py` (see §4). What is
  still missing: a schedule/job, an off-host copy, a retention policy (how long
  backups are kept is a human policy decision), encryption at rest, backup access
  control, and a restore drill against real data.
- **No restore procedure had ever been run on real data** — tests exercise a
  synthetic WAL database only.
- No off-host/offline copy; no retention policy (how long backups are kept is a
  human policy decision).
- No encryption at rest — a copied SQLite file is readable personal data.
- No backup security (access control on backups) or integrity verification.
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
```

Restore into a running deployment: stop the service, restore to the DB path with
`--force` (the utility removes the old file and its `-wal`/`-shm` sidecars),
then run `bun run db:push` (web) / let the API ensure its schema on boot, and
verify with a read query and the smoke tests (`pytest apps/api -q`,
`bun test tests/`).

**The utility has 7 tests (`apps/api/tests/test_backup_sqlite.py`)**: consistent
snapshot of an open WAL DB, refuse-overwrite, verify pass, tamper detection
(sha256 / integrity), restore round-trip, forced restore, missing-backup.
It has **not** been run against real production data — there is no production
deployment.

## 4. What is still missing (the next engineering/ops steps)

- A scheduled backup job and an off-host destination.
- Encryption at rest and access control on backups.
- A retention policy (a human decision) and a defined RPO/RTO.
- A restore drill against a copy of real data.

## 5. Status

Tool implemented and tested; scheduling, off-host copy, encryption, retention
and an RPO/RTO decision are **not** in place — `docs/MASTER_EXECUTION_TRACKER.md`
(P3-5).
