/**
 * Approval receipts (P5-30).
 *
 * Pins: resolving a queue field writes one ApprovalRecord in the same
 * transaction (decision, actor, note, decidedAt, sha256 receipt);
 * listApprovalRecords verifies each receipt; a replay writes no second record;
 * a tampered row fails verification; org scope; validation; route 400.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-approvals-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const ap = await import("@/lib/approvals");
const queue = await import("@/lib/queue");

type Principal = import("@/lib/session").Principal;
function principal(userId: string, role: Principal["role"], organizationId: string): Principal {
  return { authenticated: true, userId, role, organizationId };
}

const ORG_A = "org_ap_a";
const ORG_B = "org_ap_b";
const RX = "rx_approval_test_1";

let clinicianA: { id: string };
let clinicianB: { id: string };
let R: Principal;
let FR: Principal;

async function cleanup() {
  await db.approvalRecord.deleteMany({ where: { prescriptionId: RX } });
  await db.queueTransition.deleteMany({ where: { prescriptionId: RX } });
  await db.confirmQueueItem.deleteMany({ where: { prescriptionId: RX } });
  await db.prescription.deleteMany({ where: { id: RX } });
  await db.patient.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.user.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Approvals org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Approvals org B" } });
  clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "ap.clin.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  clinicianB = await db.user.create({
    data: { organizationId: ORG_B, email: "ap.clin.b@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  const patient = await db.patient.create({
    data: { organizationId: ORG_A, name: "Approval patient", ageYears: 44, sex: "male", contexts: "" },
    select: { id: true },
  });
  await db.prescription.create({
    data: {
      id: RX,
      rawText: "Tab Dolo 650 TDS x 5 days",
      verdict: "confirm_queue",
      confidence: 0.4,
      extractionJson: "{}",
      findingsJson: "[]",
      engineSnapshot: "test",
      patientId: patient.id,
      claimedAt: new Date(),
    },
  });
  await db.confirmQueueItem.createMany({
    data: [
      { prescriptionId: RX, fieldIndex: 1, state: "pending", rawText: "Tab Fake 10 OD" },
      { prescriptionId: RX, fieldIndex: 2, state: "pending", rawText: "Tab Other 20 BD" },
    ],
  });
  R = principal(clinicianA.id, "clinician", ORG_A);
  FR = principal(clinicianB.id, "clinician", ORG_B);
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("approval receipts", () => {
  test("pure: hash is deterministic over the tuple; any field change changes it", () => {
    const base = {
      prescriptionId: "rx1",
      fieldIndex: 1,
      decision: "confirmed",
      actorId: "u1",
      decidedAt: new Date("2026-12-31T10:00:00.000Z"),
      note: "ok",
    };
    const h1 = ap.approvalRecordHash(base);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(ap.approvalRecordHash({ ...base })).toBe(h1);
    expect(ap.approvalRecordHash({ ...base, note: "other" })).not.toBe(h1);
    expect(ap.approvalRecordHash({ ...base, decision: "rejected" })).not.toBe(h1);
    expect(ap.approvalRecordHash({ ...base, fieldIndex: 2 })).not.toBe(h1);
    expect(ap.receiptValid({ ...base, recordHash: h1 })).toBe(true);
    expect(ap.receiptValid({ ...base, note: "tampered", recordHash: h1 })).toBe(false);
  });

  test("resolving a field writes one receipt in the same transaction; confirmed and rejected both recorded", async () => {
    const r1 = await queue.resolveQueueField(RX, 1, true, {
      actor: "Dr A",
      actorId: clinicianA.id,
      note: "  ok  ",
    });
    expect(r1).toEqual({ replayed: false });
    const r2 = await queue.resolveQueueField(RX, 2, false, { actor: "Dr A", actorId: clinicianA.id });
    expect(r2).toEqual({ replayed: false });

    const rows = await db.approvalRecord.findMany({ where: { prescriptionId: RX }, orderBy: { fieldIndex: "asc" } });
    expect(rows).toHaveLength(2);
    expect(rows[0].decision).toBe("confirmed");
    expect(rows[0].organizationId).toBe(ORG_A);
    expect(rows[0].actorId).toBe(clinicianA.id);
    expect(rows[0].actorLabel).toBe("Dr A");
    expect(rows[0].note).toBe("  ok  ");
    expect(rows[0].recordHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[1].decision).toBe("rejected");
    expect(rows[1].note).toBe("human resolved the queued field");

    const listed = await ap.listApprovalRecords(R, { prescriptionId: RX });
    expect(listed.records).toHaveLength(2);
    expect(listed.records.every((r) => r.receiptValid)).toBe(true);
    expect(listed.allValid).toBe(true);
    expect(listed.records[0].decidedAt).toBe(rows[0].decidedAt.toISOString());
  });

  test("a replay writes no second record", async () => {
    const again = await queue.resolveQueueField(RX, 1, true, { actor: "Dr A", actorId: clinicianA.id });
    expect(again).toEqual({ replayed: true });
    expect(await db.approvalRecord.count({ where: { prescriptionId: RX } })).toBe(2);
  });

  test("tampering with a stored row fails its receipt; the other row stays valid", async () => {
    const first = await db.approvalRecord.findFirst({ where: { prescriptionId: RX, fieldIndex: 1 } });
    await db.approvalRecord.update({ where: { id: first!.id }, data: { note: "rewritten later" } });
    const listed = await ap.listApprovalRecords(R, { prescriptionId: RX });
    expect(listed.allValid).toBe(false);
    expect(listed.records.find((r) => r.fieldIndex === 1)?.receiptValid).toBe(false);
    expect(listed.records.find((r) => r.fieldIndex === 2)?.receiptValid).toBe(true);
  });

  test("scope and validation: other org sees none, missing prescriptionId 400", async () => {
    const foreign = await ap.listApprovalRecords(FR, { prescriptionId: RX });
    expect(foreign.records).toEqual([]);
    expect(foreign.allValid).toBe(true);
    const missing = await ap.listApprovalRecords(R, {}).catch((e) => e);
    expect(missing).toBeInstanceOf(ap.ApprovalError);
    expect(missing.status).toBe(400);
  });

  test("route: GET without prescriptionId answers 400", async () => {
    const route = await import("@/app/api/approvals/route");
    const res = await route.GET(new Request("http://localhost/api/approvals") as never);
    expect(res.status).toBe(400);
  });

  test("returns every receipt for a prescription, not just the first 200", async () => {
    const MANY = "rx_approval_many";
    await db.prescription.create({
      data: { id: MANY, rawText: "x", verdict: "confirm_queue", confidence: 0.4, extractionJson: "{}", findingsJson: "[]", engineSnapshot: "test" },
    });
    const decidedAt = new Date("2027-01-01T00:00:00.000Z");
    const data = Array.from({ length: 205 }, (_, i) => {
      const fields = { prescriptionId: MANY, fieldIndex: i, decision: "confirmed", actorId: clinicianA.id, decidedAt, note: "many" };
      return { organizationId: ORG_A, ...fields, actorLabel: "clinician", recordHash: ap.approvalRecordHash(fields) };
    });
    await db.approvalRecord.createMany({ data });
    const listed = await ap.listApprovalRecords(R, { prescriptionId: MANY });
    expect(listed.records).toHaveLength(205);
    expect(listed.records[0].fieldIndex).toBe(0);
    expect(listed.records[204].fieldIndex).toBe(204);
    expect(listed.allValid).toBe(true);
  });
});
