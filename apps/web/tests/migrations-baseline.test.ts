/**
 * Prisma migration baseline (P5-24).
 *
 * Pins the baseline migration against the schema: the lock file says sqlite,
 * every `model` in prisma/schema.prisma has a `CREATE TABLE` in some
 * migration.sql, the init migration creates exactly those tables (no stale or
 * missing table) and is non-destructive (no DROP / DELETE), and the folder has
 * at least the init migration.
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const MIGRATIONS = join(ROOT, "prisma", "migrations");
const SCHEMA = readFileSync(join(ROOT, "prisma", "schema.prisma"), "utf-8");
const INIT = join(MIGRATIONS, "20261231000000_init", "migration.sql");

function models(): string[] {
  return [...SCHEMA.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1]).sort();
}

function allSql(): string {
  const out: string[] = [];
  for (const entry of readdirSync(MIGRATIONS)) {
    const dir = join(MIGRATIONS, entry);
    if (statSync(dir).isDirectory()) {
      out.push(readFileSync(join(dir, "migration.sql"), "utf-8"));
    }
  }
  return out.join("\n");
}

describe("prisma migration baseline", () => {
  test("migration_lock.toml pins sqlite and an init migration exists", () => {
    const lock = readFileSync(join(MIGRATIONS, "migration_lock.toml"), "utf-8");
    expect(lock).toContain('provider = "sqlite"');
    expect(statSync(INIT).isFile()).toBe(true);
  });

  test("every schema model has a CREATE TABLE in the migrations", () => {
    const sql = allSql();
    const missing = models().filter((m) => !sql.includes(`CREATE TABLE "${m}"`));
    expect(missing).toEqual([]);
  });

  test("the migrations create exactly the schema's tables and are additive", () => {
    // Each new model arrives in its own migration (the init plus the additive
    // ones after it); the union must equal the schema's models and no migration
    // may drop or delete data.
    const sql = allSql();
    const created = [...new Set([...sql.matchAll(/CREATE TABLE "(\w+)"/g)].map((m) => m[1]))].sort();
    expect(created).toEqual(models());
    expect(sql).not.toMatch(/DROP TABLE/i);
    expect(sql).not.toMatch(/DELETE FROM/i);
    expect(sql).not.toMatch(/TRUNCATE/i);
    expect(sql).not.toMatch(/DROP COLUMN/i);
  });
});
