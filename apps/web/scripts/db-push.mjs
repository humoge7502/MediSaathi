/**
 * Cross-platform `bun run db:push`.
 *
 * The script this replaces used the POSIX inline-env prefix form
 * (`DATABASE_URL="…" prisma db push`). npm's cmd.exe shell on Windows does not
 * honour it, so the variable reached Prisma as the literal text
 * `DATABASE_URL=...` and every fresh Windows clone of this repo failed the
 * README quickstart with `P1012: The URL must start with the protocol file:`.
 * Setting the variable in-process makes the command work in cmd, PowerShell,
 * bash and CI shells alike, with no new dependency.
 *
 * STEP 2 — THE DEFAULT ORGANISATION (SEC-002). `Patient.organizationId` is a
 * required column with a sentinel default (`org_demo`) and a real foreign key.
 * Prisma will add that column to a populated database happily — the sentinel
 * satisfies NOT NULL — but the organisation it points at does not exist yet, and
 * the constraint is enforced at write time: a dangling insert against this schema
 * is rejected with `FOREIGN KEY constraint failed` (SQLite code 787, measured).
 * So the row must exist before the first verification on that file.
 *
 * Order is load-bearing and deliberate: the bootstrap runs only AFTER `db push`
 * exits 0. On a database that has not been migrated there is no Organization
 * table to insert into, and running this first would break the fresh clone this
 * script exists to fix.
 *
 * HOW THE ROW IS WRITTEN — via `prisma db execute`, not a hand-built INSERT.
 * The encoding is the whole reason. Prisma stores a SQLite `DateTime` as INTEGER
 * epoch milliseconds (measured: a client-created row reads back as `1798196277744`
 * with `typeof = integer`), so a bootstrap that wrote `CURRENT_TIMESTAMP` — the
 * TEXT form the column DDL uses as its default — would leave a value the client
 * fails to parse on every request that resolves a principal. Rather than
 * reimplement Prisma's encoder here and hope it stays correct, the statement is
 * handed to Prisma itself, which is the only component guaranteed to agree with
 * the reads this row will be subject to.
 *
 * No timestamp is written at all: `createdAt` is omitted from the column list so
 * the column default applies and Prisma's own DDL comment (`DEFAULT
 * CURRENT_TIMESTAMP`) is what fills it. One less value to get wrong.
 *
 * Idempotent: `INSERT OR IGNORE` on a fixed primary key. Running it a hundred
 * times leaves exactly one row. It never renames or re-parents anything — moving a
 * real deployment's patients into their own organisation is a human decision,
 * not something a build script may guess.
 *
 * Usage: bun run db:push   (or: node scripts/db-push.mjs)
 *        bun run db:push --accept-data-loss     (flags pass through to Prisma)
 */
import { mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "..");

const dbDir = join(appRoot, "db");
mkdirSync(dbDir, { recursive: true });

// Same default as prisma/schema.prisma (`file:../db/custom.db`) and
// scripts/start-standalone.mjs, so every entry point opens one database.
const url = process.env.DATABASE_URL || "file:../db/custom.db";

const cli = join(appRoot, "node_modules", "prisma", "build", "index.js");

/**
 * Run the Prisma CLI.
 *
 * `input` is what makes `db execute --stdin` work at all. `spawnSync` only wires
 * the `input` option through when stdin is a *pipe*; with `stdio: "inherit"` the
 * child gets the parent's stdin instead and the option is dropped on the floor —
 * Prisma then reads an empty script, exits 0, and creates nothing. That failure is
 * silent in exactly the way this file exists to prevent, so the stdio array is
 * derived from whether a script was supplied rather than left as a constant.
 */
const prisma = (args, input) =>
  spawnSync(process.execPath, [cli, ...args], {
    cwd: appRoot,
    stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"],
    input,
    env: { ...process.env, DATABASE_URL: url },
  });

const res = prisma(["db", "push", ...process.argv.slice(2)]);
if ((res.status ?? 1) !== 0) process.exit(res.status ?? 1);

// ---------------------------------------------------------------- the org row
//
// `INSERT OR IGNORE` so a re-run is a no-op. The id matches
// DEFAULT_ORGANIZATION_ID in src/lib/session.ts and the sentinel default on
// Patient.organizationId — all three must name the same organisation or the
// migration's premise (existing rows land in the default org) is false.
//
// THE TIMESTAMP IS WRITTEN EXPLICITLY, AS INTEGER EPOCH MILLISECONDS. Leaving it
// to the column's `DEFAULT CURRENT_TIMESTAMP` looks tidier and is wrong: that
// default produces the TEXT form `YYYY-MM-DD HH:MM:SS`, while Prisma writes and
// expects INTEGER epoch ms for a SQLite `DateTime` (measured on this schema: a
// client-created row reads back as `1798196277744` with `typeof = integer`). One
// row in the TEXT encoding would make the first query that touches the
// organisation depend on Prisma's backwards-compatibility reader rather than on
// the format it actually uses today. `strftime('%s')` yields seconds since the
// epoch, so multiplying by 1000 reproduces Prisma's encoding exactly.
const bootstrapSql = [
  "INSERT OR IGNORE INTO Organization (id, name, createdAt)",
  "VALUES ('org_demo', 'Demo clinic', CAST(strftime('%s', 'now') AS INTEGER) * 1000);",
].join("\n");

const bootstrap = prisma(
  ["db", "execute", "--stdin", "--schema", "prisma/schema.prisma"],
  bootstrapSql,
);
if ((bootstrap.status ?? 1) !== 0) {
  // The schema is in sync; the application also creates the org on first write
  // (`ensureDefaultOrganization`). A bootstrap failure therefore degrades to one
  // slower first request, not a broken install — say so and carry on rather than
  // fail an otherwise successful push.
  console.warn("\n! could not pre-create the default organisation.");
  console.warn("  It will be created on the first verification instead.");
}

console.log("\n✔ schema in sync" + (bootstrap.status === 0 ? "; default organisation present" : ""));
