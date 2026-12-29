/**
 * Self-service active sessions (threat model T5).
 *
 * Pins: authenticated-only and current-token verification, own-user isolation,
 * credential-free session summaries, active-only filtering, no revoking the
 * current session through the manage API, foreign/missing targets 404,
 * revoke-others keeping the current session, and attributed audit rows.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-account-sessions-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const sm = await import("@/lib/session-management");
const { createSession, principalFromToken, hashToken, SESSION_IDLE_MS } = await import("@/lib/session");
type Principal = import("@/lib/session").Principal;

const ORG_A = "org_account_sessions_a";
const ORG_B = "org_account_sessions_b";
const DUMMY_HASH = "scrypt$32768$8$1$AA==$AA==";

let userA: { id: string };
let userB: { id: string };
let PA: Principal;

async function cleanup() {
  const users = await db.user.findMany({
    where: { organizationId: { in: [ORG_A, ORG_B] } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  await db.session.deleteMany({ where: { userId: { in: ids } } });
  await db.passwordResetToken.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
}

async function sessionIdFor(token: string): Promise<string> {
  const row = await db.session.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row) throw new Error("session row missing for test token");
  return row.id;
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Sessions clinic A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Sessions clinic B" } });
  userA = await db.user.create({
    data: { organizationId: ORG_A, email: "sessions.a@example.invalid", passwordHash: DUMMY_HASH, role: "clinician" },
    select: { id: true },
  });
  userB = await db.user.create({
    data: { organizationId: ORG_B, email: "sessions.b@example.invalid", passwordHash: DUMMY_HASH, role: "clinician" },
    select: { id: true },
  });
  PA = { organizationId: ORG_A, userId: userA.id, role: "clinician", authenticated: true };
}, 120_000);

beforeEach(async () => {
  await db.session.deleteMany({ where: { userId: { in: [userA.id, userB.id] } } });
});

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("active-session listing", () => {
  test("requires a real authenticated principal whose cookie resolves to their own live session", async () => {
    const token = (await createSession(userA.id)).token;
    const demo = { ...PA, authenticated: false, userId: null };
    const otherUserToken = (await createSession(userB.id)).token;
    for (const call of [
      sm.listOwnSessions(demo, token),
      sm.listOwnSessions(PA, null),
      sm.listOwnSessions(PA, "not-a-real-session-token"),
      sm.listOwnSessions(PA, otherUserToken),
    ]) {
      const err = await call.catch((e) => e);
      expect(err).toBeInstanceOf(sm.SessionManagementError);
      expect((err as { status: number }).status).toBe(401);
    }
  });

  test("lists only active sessions of the caller, marks the current one, and leaks no token material", async () => {
    const s1 = await createSession(userA.id);
    const s2 = await createSession(userA.id);
    const otherUser = await createSession(userB.id);
    const revoked = await createSession(userA.id);
    const expired = await createSession(userA.id);
    const idle = await createSession(userA.id);
    await db.session.update({ where: { tokenHash: hashToken(revoked.token) }, data: { revokedAt: new Date() } });
    await db.session.update({
      where: { tokenHash: hashToken(expired.token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await db.session.update({
      where: { tokenHash: hashToken(idle.token) },
      data: { lastSeenAt: new Date(Date.now() - SESSION_IDLE_MS - 1000) },
    });

    const rows = await sm.listOwnSessions(PA, s1.token);
    const ids = rows.map((r) => r.id);
    const id1 = await sessionIdFor(s1.token);
    const id2 = await sessionIdFor(s2.token);
    expect(ids.sort()).toEqual([id1, id2].sort());
    expect(rows.filter((r) => r.current)).toHaveLength(1);
    expect(rows.find((r) => r.current)?.id).toBe(id1);
    expect(ids).not.toContain(await sessionIdFor(otherUser.token));
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(["createdAt", "current", "expiresAt", "id", "lastSeenAt"]);
    }
    const serialized = JSON.stringify(rows);
    expect(serialized).not.toContain(s1.token);
    expect(serialized).not.toContain(hashToken(s1.token));
  });
});

describe("revoking sessions", () => {
  test("revokes one other owned session; current, foreign and missing ids are protected", async () => {
    const current = await createSession(userA.id);
    const other = await createSession(userA.id);
    const otherUser = await createSession(userB.id);
    const currentId = await sessionIdFor(current.token);
    const otherId = await sessionIdFor(other.token);
    const foreignId = await sessionIdFor(otherUser.token);

    const currentErr = await sm.revokeOwnSession(PA, current.token, currentId).catch((e) => e);
    expect(currentErr).toBeInstanceOf(sm.SessionManagementError);
    expect((currentErr as { status: number }).status).toBe(409);

    expect(await sm.revokeOwnSession(PA, current.token, otherId)).toBe(1);
    expect(await principalFromToken(other.token)).toBeNull();
    expect(await principalFromToken(current.token)).not.toBeNull();

    for (const target of [foreignId, "missing-session-id"]) {
      const err = await sm.revokeOwnSession(PA, current.token, target).catch((e) => e);
      expect(err).toBeInstanceOf(sm.SessionManagementError);
      expect((err as { status: number }).status).toBe(404);
    }

    const audit = await db.auditLog.findFirst({
      where: { action: "account.session_revoked", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(audit?.actorId).toBe(userA.id);
    expect(JSON.parse(audit!.metaJson)).toMatchObject({ sessionId: otherId });
  });

  test("revoking all others keeps the current session and never crosses users", async () => {
    const current = await createSession(userA.id);
    const a2 = await createSession(userA.id);
    const a3 = await createSession(userA.id);
    const b1 = await createSession(userB.id);

    expect(await sm.revokeOtherSessions(PA, current.token)).toBe(2);
    expect(await principalFromToken(current.token)).not.toBeNull();
    expect(await principalFromToken(a2.token)).toBeNull();
    expect(await principalFromToken(a3.token)).toBeNull();
    expect(await principalFromToken(b1.token)).not.toBeNull();

    const audit = await db.auditLog.findFirst({
      where: { action: "account.other_sessions_revoked", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(audit?.actorId).toBe(userA.id);
    expect(JSON.parse(audit!.metaJson)).toMatchObject({ count: 2 });
  });
});
