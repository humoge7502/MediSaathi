# DATA RETENTION — a read-only data-age inventory, and what is still undecided

**Document ID:** PRIV-RET-001
**Date:** 2026-12-31 (tracker P3-18)
**Status:** inventory tool implemented and tested; **no retention schedule, no
deletion workflow, no legal hold** — those are open privacy decisions.

> **What this is.** `tools/retention_report.py` reports how old the rows in the
> product SQLite database are, table by table. It opens the database
> **read-only**, deletes nothing and applies no policy.

## What the tool does

```
python tools/retention_report.py [--db PATH] [--json] [--now ISO8601]
```

- Scans every table with a `createdAt` column (Prisma stores DateTime as epoch
  milliseconds; ISO text is tolerated). Internal tables (`sqlite_*`,
  `_prisma_migrations`, `_*`) are skipped; tables without `createdAt` are listed
  as **undated** and not bucketed.
- Per table: total rows, dated rows, null-`createdAt` rows, age distribution
  (**≤30 d**, **31–365 d**, **>365 d**, **future** relative to the as-of
  instant), oldest and newest timestamp.
- `--json` prints the same report as JSON; `--now` fixes the as-of instant.
- Exit 2 if the database is missing/unreadable. `make retention-report` runs it
  against the default database `apps/web/db/custom.db`.

## What is NOT built (deliberately, and stated in the tracker)

- **No retention schedule.** No table has an approved retention period; the
  counts above exist so a policy can be written with real numbers.
- **No deletion or anonymisation workflow.** Erasure conflicts with the
  tamper-evident audit chain (`AuditLog.entryHash`, P3-14) and with the
  record-keeping rationale; resolving that conflict is the open decision in
  `docs/global-platform/PRIVACY_ARCHITECTURE.md` and
  `docs/HUMAN_REQUIRED_DECISIONS.md`, not an engineering choice.
- **No legal hold**, no backup retention, no off-host copy (see
  `docs/BACKUP_AND_RECOVERY.md`).
- The API store (`apps/medisaathi.db`) is not scanned by default (it has no
  `createdAt` column; it uses `created_at`).

## Why only the inventory

Writing a retention schedule means choosing how long clinical records, audit
rows and consent records must be kept — a decision with legal and clinical
consequences. Engineering can give the age distribution and implement a
deletion workflow once directed; it cannot pick the numbers.
