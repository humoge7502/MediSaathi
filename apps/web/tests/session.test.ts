/**
 * Session expiry, revocation and token handling (SEC-001).
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * `docs/SECURITY_TEST_REPORT.md` §3 named the gap: the session row logic in
 * `src/lib/session.ts` — idle cap, absolute expiry, revocation, hashing — had
 * no automated test. `principalFromToken` is the one function that decides
 * whether a RAW cookie token is a live session; a bug there is an authentication
 * bypass (a revoked or expired session that still authenticates).
 *
 * These tests drive the real function against a real (temporary) Prisma SQLite
 * database — the same `prisma db push` fixture the tenancy/reminders suites use.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-session-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;

const { db } = await import("@/lib/db");
const {
  createSession,
  revokeSessionByToken,
  revokeUserSessions,
  principalFromToken,
  hashToken,
  newSessionToken,
  SESSION_IDLE_MS,
} = await import("@/lib/session");

const ORG = "org_session_test";
const USER_EMAIL = "session.test@example.invalid";
let userId = "";

async function makeSession() {
  await db.session.updateMany({ where: { userId }, data: { revokedAt: new Date() } });
  const { token } = await createSession(userId);
  return token;
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await db.organization.upsert({
    where: { id: ORG },
    update: {},
    create: { id: ORG, name: "Session test clinic" },
  });
  const user = await db.user.upsert({
    where: { email: USER_EMAIL },
    update: { organizationId: ORG, role: "clinician" },
    create: {
      organizationId: ORG,
      email: USER_EMAIL,
      passwordHash: "scrypt$32768$8$1$AA==$AA==", // never verified here
      role: "clinician",
    },
  });
  userId = user.id;
}, 120_000);

afterAll(async () => {
  await db.session.deleteMany({ where: { userId } });
  await db.user.deleteMany({ where: { id: userId } });
  await db.organization.deleteMany({ where: { id: ORG } });
});

describe("session token", () => {
  test("a freshly created session token resolves to its user's principal", async () => {
    const token = await makeSession();
    const p = await principalFromToken(token);
    expect(p).not.toBeNull();
    expect(p!.authenticated).toBe(true);
    expect(p!.userId).toBe(userId);
    expect(p!.organizationId).toBe(ORG);
    expect(p!.role).toBe("clinician");
  });

  test("the database stores only the hash, never the raw token", async () => {
    const token = await makeSession();
    const row = await db.session.findUnique({ where: { tokenHash: hashToken(token) } });
    expect(row).not.toBeNull();
    expect(row!.tokenHash).toBe(hashToken(token));
    expect(row!.tokenHash).not.toBe(token);
    expect(JSON.stringify(row)).not.toContain(token);
  });

  test("an unknown or forged token resolves to null", async () => {
    expect(await principalFromToken(newSessionToken())).toBeNull();
    expect(await principalFromToken("not-a-real-token")).toBeNull();
  });

  test("revoking a session makes it resolve to null", async () => {
    const token = await makeSession();
    expect(await principalFromToken(token)).not.toBeNull();
    expect(await revokeSessionByToken(token)).toBe(true);
    expect(await principalFromToken(token)).toBeNull();
  });

  test("revokeUserSessions revokes every live session for the user", async () => {
    const a = await makeSession();
    const b = await createSession(userId).then((s) => s.token);
    await revokeUserSessions(userId);
    expect(await principalFromToken(a)).toBeNull();
    expect(await principalFromToken(b)).toBeNull();
  });

  test("a session whose absolute expiry has passed resolves to null", async () => {
    const token = await makeSession();
    await db.session.update({
      where: { tokenHash: hashToken(token) },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    expect(await principalFromToken(token)).toBeNull();
  });

  test("a session idle longer than the idle cap resolves to null", async () => {
    const token = await makeSession();
    await db.session.update({
      where: { tokenHash: hashToken(token) },
      data: { lastSeenAt: new Date(Date.now() - SESSION_IDLE_MS - 60_000) },
    });
    expect(await principalFromToken(token)).toBeNull();
  });

  test("a successful lookup slides lastSeenAt", async () => {
    const token = await makeSession();
    const before = await db.session.findUnique({ where: { tokenHash: hashToken(token) } });
    // move lastSeenAt back inside the idle window but clearly earlier
    const earlier = new Date(Date.now() - 60_000);
    await db.session.update({
      where: { tokenHash: hashToken(token) },
      data: { lastSeenAt: earlier },
    });
    expect(await principalFromToken(token)).not.toBeNull();
    const after = await db.session.findUnique({ where: { tokenHash: hashToken(token) } });
    expect(after!.lastSeenAt.getTime()).toBeGreaterThan(before!.lastSeenAt.getTime() - 1);
    expect(after!.lastSeenAt.getTime()).toBeGreaterThan(earlier.getTime());
  });
});
