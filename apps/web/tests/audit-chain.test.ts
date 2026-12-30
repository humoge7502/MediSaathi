/**
 * Audit hash-chain integrity (SEC-009 follow-on).
 *
 * The chain is tamper-evident, not immutable: these tests prove that changed
 * fields, deleted/reordered links, unsigned insertions, and a truncated tail
 * are detected by `verifyAuditChain`, and that concurrent local appends remain
 * contiguous. A database administrator who rewrites every row and the head is
 * outside this claim (documented in src/lib/audit-chain.ts).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-audit-chain-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(30_000);

const { db } = await import("@/lib/db");
const chain = await import("@/lib/audit-chain");
const helpers = await import("@/lib/api-helpers");
const auditQuery = await import("@/lib/audit-query");
const verifyRoute = await import("@/app/api/audit/verify/route");
type Principal = import("@/lib/session").Principal;

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
});

async function append(organizationId: string, action = "test.event") {
  const result = await chain.appendAuditEntry({
    organizationId,
    actorId: null,
    action,
    metaJson: JSON.stringify({ action }),
  });
  expect(result).not.toBeNull();
  return result!;
}

async function seedChain(organizationId: string, count = 3) {
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    entries.push(await append(organizationId, `test.event_${i}`));
  }
  return entries;
}

describe("audit hash chain", () => {
  test("links entries per organisation and leaves legacy rows unhashed", async () => {
    const orgA = "org_chain_a";
    const orgB = "org_chain_b";
    await db.auditLog.create({
      data: {
        organizationId: orgA,
        actorId: null,
        action: "legacy.event",
        metaJson: "{}",
      },
    });

    const first = await append(orgA);
    const second = await append(orgA);
    const other = await append(orgB);
    expect([first.seq, second.seq, other.seq]).toEqual([1, 2, 1]);
    expect(first.prevHash).toBeNull();
    expect(second.prevHash).toBe(first.entryHash);
    expect(other.prevHash).toBeNull();
    expect(second.entryHash).not.toBe(first.entryHash);

    const a = await chain.verifyAuditChain(orgA);
    expect(a.hasChain).toBe(true);
    expect(a.valid).toBe(true);
    expect(a.entries).toBe(2);
    expect(a.unhashedEntries).toBe(0);
    expect(a.headSeq).toBe(2);
    expect(a.computedSeq).toBe(2);

    const b = await chain.verifyAuditChain(orgB);
    expect(b.valid).toBe(true);
    expect(b.entries).toBe(1);
    expect(b.headSeq).toBe(1);

    const legacy = await db.auditLog.findFirst({ where: { action: "legacy.event" } });
    expect(legacy).not.toBeNull();
    expect(legacy!.seq).toBeNull();
    expect(legacy!.entryHash).toBeNull();
  });

  test("the central audit helper writes a chained, attributable row exposed by the read service", async () => {
    const org = "org_chain_helper";
    await helpers.audit(
      "verify.run",
      { verdict: "pass" },
      { organizationId: org, actorId: "actor-1" },
    );
    const principal: Principal = {
      organizationId: org,
      userId: "admin-1",
      role: "admin",
      authenticated: true,
    };
    const events = await auditQuery.listAuditEvents(principal);
    expect(events).toHaveLength(1);
    expect(events[0].action).toBe("verify.run");
    expect(events[0].chain).toMatchObject({ chainId: org, seq: 1, prevHash: null });
    expect(events[0].chain!.entryHash).toMatch(/^[0-9a-f]{64}$/);

    const verification = await auditQuery.verifyOrganizationAuditChain(principal);
    expect(verification.valid).toBe(true);
    expect(verification.entries).toBe(1);

    const clinician: Principal = { ...principal, role: "clinician" };
    const err = await auditQuery.verifyOrganizationAuditChain(clinician).catch((e) => e);
    expect(err).toBeInstanceOf(auditQuery.AuditQueryError);
    expect(err.status).toBe(403);
  });

  test("detects changed content and a changed head", async () => {
    const tampered = "org_chain_content_tamper";
    await seedChain(tampered);
    await db.auditLog.update({
      where: { chainId_seq: { chainId: tampered, seq: 2 } },
      data: { metaJson: JSON.stringify({ changed: true }) },
    });
    const contentCheck = await chain.verifyAuditChain(tampered);
    expect(contentCheck.valid).toBe(false);
    expect(contentCheck.problems.map((p) => p.code)).toContain("entry_hash_mismatch");
    expect(contentCheck.problems.find((p) => p.code === "entry_hash_mismatch")!.seq).toBe(2);

    const headTampered = "org_chain_head_tamper";
    await seedChain(headTampered);
    await db.auditChainHead.update({
      where: { chainId: headTampered },
      data: { headHash: "0".repeat(64) },
    });
    const headCheck = await chain.verifyAuditChain(headTampered);
    expect(headCheck.valid).toBe(false);
    expect(headCheck.problems.map((p) => p.code)).toContain("head_mismatch");
  });

  test("detects a deleted middle link and a truncated tail", async () => {
    const middle = "org_chain_middle_delete";
    await seedChain(middle);
    await db.auditLog.delete({ where: { chainId_seq: { chainId: middle, seq: 2 } } });
    const middleCheck = await chain.verifyAuditChain(middle);
    expect(middleCheck.valid).toBe(false);
    const middleCodes = middleCheck.problems.map((p) => p.code);
    expect(middleCodes).toContain("sequence_gap");
    expect(middleCodes).toContain("prev_hash_mismatch");

    const tail = "org_chain_tail_delete";
    await seedChain(tail);
    await db.auditLog.delete({ where: { chainId_seq: { chainId: tail, seq: 3 } } });
    const tailCheck = await chain.verifyAuditChain(tail);
    expect(tailCheck.valid).toBe(false);
    expect(tailCheck.headSeq).toBe(3);
    expect(tailCheck.computedSeq).toBe(2);
    expect(tailCheck.problems.map((p) => p.code)).toContain("head_mismatch");
  });

  test("detects an unsigned row inserted into an organisation chain", async () => {
    const org = "org_chain_unsigned";
    await seedChain(org, 2);
    await db.auditLog.create({
      data: {
        organizationId: org,
        actorId: null,
        action: "unsigned.injected",
        metaJson: "{}",
        chainId: org,
        seq: null,
      },
    });
    const check = await chain.verifyAuditChain(org);
    expect(check.valid).toBe(false);
    expect(check.unhashedEntries).toBe(1);
    expect(check.problems.map((p) => p.code)).toContain("unhashed_entries");
  });

  test("concurrent local appends produce a contiguous, verifiable chain", async () => {
    const org = "org_chain_concurrent";
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) => append(org, `test.concurrent_${i}`)),
    );
    expect(results.every((r) => r !== null)).toBe(true);
    expect(results.map((r) => r!.seq).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
    const check = await chain.verifyAuditChain(org);
    expect(check.valid).toBe(true);
    expect(check.entries).toBe(12);
    expect(check.headSeq).toBe(12);
  });

  test("an empty chain is reported as absent rather than falsely verified", async () => {
    const check = await chain.verifyAuditChain("org_chain_never_used");
    expect(check.hasChain).toBe(false);
    expect(check.entries).toBe(0);
    expect(check.valid).toBe(true);
    expect(check.headSeq).toBeNull();
    expect(check.problems).toEqual([]);
  });

  test("admin verify route is org-scoped and returns structural findings only", async () => {
    await helpers.audit("test.route_chain", { route: true }, { organizationId: "org_demo" });
    const res = await verifyRoute.GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data: {
        chainId: string;
        hasChain: boolean;
        valid: boolean;
        entries: number;
        problems: unknown[];
      };
    };
    expect(body.ok).toBe(true);
    expect(body.data.chainId).toBe("org_demo");
    expect(body.data.hasChain).toBe(true);
    expect(body.data.valid).toBe(true);
    expect(body.data.entries).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(body.data)).not.toContain("test.route_chain");
  });
});
