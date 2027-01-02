/**
 * Boot server for the AUTH-ENFORCED HTTP-level e2e suite (e2e-auth/).
 *
 * WHY THIS EXISTS. `docs/SECURITY_TEST_REPORT.md` named the gap: the 401/403
 * decision paths were unit-tested with injected `GateDeps`, and session
 * expiry/revocation was unit-tested against `principalFromToken`, but nothing
 * had ever driven a REAL HTTP request with a forged, expired or revoked cookie
 * against a running server. The main Playwright suite runs with the demo
 * opt-out `MEDISAATHI_AUTH_DEV_OPEN=1` (anonymous owner), so it cannot exercise
 * the gate. This script starts the production standalone build with the default
 * posture — authentication ENFORCED — on its own port and its own throwaway
 * database (`db/e2e-auth.db`, gitignored).
 *
 * The fixture accounts hold no patient data. The spec creates session rows
 * (expired / revoked / live) directly with Prisma against the same file.
 *
 * Never point this at a real database: it deletes the `e2e-auth.db` file first.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "..");
const dbDir = join(appRoot, "db");
mkdirSync(dbDir, { recursive: true });
const dbPath = join(dbDir, "e2e-auth.db");

// A clean throwaway database every run. This file is gitignored (*.db).
for (const suffix of ["", "-wal", "-shm"]) {
  rmSync(dbPath + suffix, { force: true });
}

const dbUrl = `file:${dbPath}`;
const env = {
  ...process.env,
  DATABASE_URL: dbUrl,
  NODE_ENV: "production",
  PORT: process.env.PORT || "3458",
};
// The auth-config sets these explicitly; defensively make sure the demo
// opt-out can never leak into an auth-enforced run.
delete env.MEDISAATHI_AUTH_DEV_OPEN;
delete env.MEDISAATHI_ENABLE_PAYMENT_COLLECTION;

// 1. Apply the schema to the throwaway database.
const prismaCli = join(appRoot, "node_modules", "prisma", "build", "index.js");
const push = spawnSync(process.execPath, [prismaCli, "db", "push", "--skip-generate"], {
  cwd: appRoot,
  env,
  stdio: "inherit",
});
if (push.status !== 0) process.exit(push.status ?? 1);

// 2. Seed one organisation and the fixture accounts (including dedicated
//    accounts for password change/reset HTTP tests). The hash format matches
// src/lib/password.ts (`scrypt$N$r$p$saltB64$hashB64`, scryptSync with the same
// N/r/p/maxmem). If the production verifier ever stops understanding this
// format, the auth suite's login tests fail — which is the point.
const PASSWORD = process.env.MEDISAATHI_E2E_PASSWORD || "e2e-auth-password-2026";
const N = 32768;
const R = 8;
const P = 1;
function hashPassword(plain) {
  const salt = randomBytes(16);
  const derived = scryptSync(plain.normalize("NFKC"), salt, 32, {
    N,
    r: R,
    p: P,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

const ORG = "org_e2e_auth";
const USERS = [
  { email: "owner@e2e.invalid", role: "owner" },
  { email: "viewer@e2e.invalid", role: "viewer" },
  { email: "clinician@e2e.invalid", role: "clinician" },
  { email: "caregiver@e2e.invalid", role: "caregiver" },
  { email: "change@e2e.invalid", role: "viewer" },
  { email: "reset@e2e.invalid", role: "viewer" },
];

const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
try {
  await prisma.organization.create({ data: { id: ORG, name: "Auth e2e clinic" } });
  for (const u of USERS) {
    await prisma.user.create({
      data: {
        organizationId: ORG,
        email: u.email,
        passwordHash: hashPassword(PASSWORD),
        role: u.role,
      },
    });
  }
} finally {
  await prisma.$disconnect();
}

// 3. Start the standalone server with authentication enforced.
const child = spawn(process.execPath, [join(appRoot, "scripts", "start-standalone.mjs")], {
  cwd: appRoot,
  env,
  stdio: "inherit",
});
child.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
