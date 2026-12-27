# BACKUP_AND_RECOVERY — what exists, what does not, and what a restore would take

**Document ID:** SEC-BR-001
**Version:** 1.0
**Date:** 2026-12-27
**Status:** **NOT IMPLEMENTED.** No automated backup, no restore drill, no
off-host copy, no encryption at rest.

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

- **No backup job, script or schedule** anywhere in the repository.
- **No restore procedure ever run** (`docs/SECURITY_TEST_REPORT.md` §3).
- No off-host/offline copy; no retention policy (how long backups are kept is a
  human policy decision).
- No encryption at rest — a copied SQLite file is readable personal data.
- No backup security (access control on backups) or integrity verification.
- No defined RPO / RTO — these are business/clinical risk-acceptance decisions.
- WAL mode means the `.db` alone may not include recent committed data — the
  `-wal` sidecar must be considered, or the copy taken through SQLite's backup
  API.

## 3. Manual procedure that would work (untested in this repo)

Stop writes or use SQLite's online backup, never `cp` a live WAL database.

- API tier: `sqlite3 <db> ".backup '<dest>'"` (or Python `sqlite3` `Connection.backup`).
- Web tier: same, pointing at `DATABASE_URL`'s file path; or stop the Next.js
  server and copy the file plus `-wal`/`-shm`.
- Restore: stop the service, replace the DB file with a verified backup, run
  `bun run db:push` (web) / the API's schema ensure on boot, then verify with a
  read query and the smoke tests (`pytest apps/api -q`, `bun test tests/`).

**Verification of a restore is what makes a backup a backup.** None has been
performed.

## 4. Recommended next step (engineering, safe to do)

Add a small, tested SQLite online-backup utility and a restore drill against a
throwaway copy (a temp directory), gated in CI. Until that exists this section is
a plan, not a control.

## 5. Status

`NOT_STARTED` in `docs/MASTER_EXECUTION_TRACKER.md` (P3-5).
