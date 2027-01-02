# DATABASE MIGRATIONS — Prisma baseline (P5-24)

**Document ID:** PLAT-MIG-001
**Date:** 2026-12-31
**Status:** baseline migration added and pinned; CI applies it to a fresh
database and checks for drift. `prisma db push` remains the test/local path.

## What exists

| File | What it is |
|---|---|
| `apps/web/prisma/migrations/20261231000000_init/migration.sql` | the baseline: every `CREATE TABLE` / index / foreign key for `schema.prisma`, generated from the **committed** schema with `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` |
| `apps/web/prisma/migrations/migration_lock.toml` | `provider = "sqlite"` |
| `apps/web/tests/migrations-baseline.test.ts` | pins the lock file, that every schema `model` has a `CREATE TABLE` in the migrations, that the init migration creates **exactly** the schema's tables and is non-destructive (no `DROP TABLE` / `DELETE FROM` / `TRUNCATE`) |
| `.github/workflows/ci.yml` step *Prisma migration baseline applies to a fresh SQLite database* | runs `migrate deploy` against a fresh file and `migrate diff --from-url … --to-schema-datamodel … --exit-code` (fails on any drift) |

The baseline was verified locally: `migrate deploy` on a fresh file, then
`migrate diff --exit-code` → **No difference detected**.

## How to use it

- **Fresh database:** `DATABASE_URL="file:./db/local.db" bunx prisma migrate deploy`
  (from `apps/web`).
- **A database created earlier by `prisma db push`** that already matches the
  schema: baseline it once with
  `bunx prisma migrate resolve --applied 20261231000000_init`, then deploy later
  migrations normally.
- **Tests / local development:** `bun run db:push` is unchanged — each test
  file pushes the schema into a throwaway SQLite file. `bun run db:migrate`
  (`prisma migrate dev`) now works because the migrations folder exists.
- **Changing the schema:** edit `prisma/schema.prisma`, then
  `bunx prisma migrate dev --name <change>` to add the next migration. Never
  rewrite an applied migration.

## Rules

- Additive changes only (nullable columns, new tables) — the same rule the rest
  of the repository follows.
- The baseline contains no destructive statement; the test fails if one is
  added to it.
- The baseline was generated from the **committed** schema, so the peer's
  in-flight caregiver-code change is not part of it; it will arrive as its own
  migration when that work lands.

## Not done

- No production deployment runs migrations yet (deployment is documented only).
- No data backfill migration exists; one-shot scripts (`scripts/…`) stay
  separate.
