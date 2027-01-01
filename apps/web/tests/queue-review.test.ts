/**
 * Pharmacist review workflow extensions (Phase Five D): assignment, comments
 * and escalation flags on the confirm queue — org-scoped, role-gated, attributed.
 *
 * The queue's safety law is unchanged by this feature (tested elsewhere):
 * assignment, comments and escalation flags never resolve a field and never
 * unblock a plan.
 * These tests pin the new boundaries:
 *  - an assignee must be a clinical reviewer OF THE CALLER'S ORGANISATION;
 *  - missing / foreign / unclaimed queue rows all answer with one 404 text;
 *  - comments are append-only and attributed to the authenticated principal;
 *  - audit rows for assign/unassign/comment carry organisation + actor id.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-queue-review-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const svc = await import("@/lib/queue-review");
const { queueHistory, queueStatus, resolveQueueField } = await import("@/lib/queue");
type Principal = import("@/lib/session").Principal;

const ORG_A = "org_qr_a";
const ORG_B = "org_qr_b";

let rxPending: string;
let rxResolved: string;
let rxNoRow: string;
let rxUnclaimed: string;
let rxForeign: string;
let rxResolvedAssign: string;
let rxEscalation: string;
let rxResolvedRecord: string;

let reviewerA: { id: string };
let ownerA: { id: string };
let viewerA: { id: string };
let caregiverA: { id: string };
let reviewerB: { id: string };

function principal(userId: string, role: Principal["role"], organizationId: string, authenticated = true): Principal {
  return { organizationId, userId, role, authenticated };
}

let R: Principal;
let O: Principal;
let FOREIGN: Principal;

async function cleanup() {
  const orgIds = [ORG_A, ORG_B];
  const patients = await db.patient.findMany({
    where: { organizationId: { in: orgIds } },
    select: { id: true },
  });
  const patientIds = patients.map((p) => p.id);
  // Our prescriptions: claimed ones point at our patients, and the unclaimed
  // fixture (patientId null) is found by its QR-TEST rawText tag. Queue rows
  // must go before the prescriptions they reference.
  const prescriptions = await db.prescription.findMany({
    where: { OR: [{ patientId: { in: patientIds } }, { rawText: { contains: "QR-TEST-" } }] },
    select: { id: true },
  });
  const rxIds = prescriptions.map((p) => p.id);
  if (rxIds.length) {
    await db.queueComment.deleteMany({ where: { prescriptionId: { in: rxIds } } });
    await db.queueTransition.deleteMany({ where: { prescriptionId: { in: rxIds } } });
    await db.confirmQueueItem.deleteMany({ where: { prescriptionId: { in: rxIds } } });
    await db.prescription.deleteMany({ where: { id: { in: rxIds } } });
  }
  await db.queueComment.deleteMany({ where: { author: { organizationId: { in: orgIds } } } });
  await db.patient.deleteMany({ where: { organizationId: { in: orgIds } } });
  await db.session.deleteMany({ where: { user: { organizationId: { in: orgIds } } } });
  await db.auditLog.deleteMany({ where: { organizationId: { in: orgIds } } });
  await db.user.deleteMany({ where: { organizationId: { in: orgIds } } });
  await db.organization.deleteMany({ where: { id: { in: orgIds } } });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();

  await db.organization.create({ data: { id: ORG_A, name: "Queue review clinic A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Queue review clinic B" } });

  reviewerA = await db.user.create({ data: { organizationId: ORG_A, email: "qr.reviewer@example.invalid", passwordHash: "scrypt$32768$8$1$AA==$AA==", role: "clinician" }, select: { id: true } });
  ownerA = await db.user.create({ data: { organizationId: ORG_A, email: "qr.owner@example.invalid", passwordHash: "scrypt$32768$8$1$AA==$AA==", role: "owner" }, select: { id: true } });
  viewerA = await db.user.create({ data: { organizationId: ORG_A, email: "qr.viewer@example.invalid", passwordHash: "scrypt$32768$8$1$AA==$AA==", role: "viewer" }, select: { id: true } });
  caregiverA = await db.user.create({ data: { organizationId: ORG_A, email: "qr.caregiver@example.invalid", passwordHash: "scrypt$32768$8$1$AA==$AA==", role: "caregiver" }, select: { id: true } });
  reviewerB = await db.user.create({ data: { organizationId: ORG_B, email: "qr.reviewer.b@example.invalid", passwordHash: "scrypt$32768$8$1$AA==$AA==", role: "clinician" }, select: { id: true } });

  R = principal(reviewerA.id, "clinician", ORG_A);
  O = principal(ownerA.id, "owner", ORG_A);
  FOREIGN = principal(reviewerB.id, "clinician", ORG_B);

  const patientA = await db.patient.create({
    data: { organizationId: ORG_A, name: "QR-TEST patient A", ageYears: 60, sex: "female", contexts: "" },
  });
  const patientB = await db.patient.create({
    data: { organizationId: ORG_B, name: "QR-TEST patient B", ageYears: 55, sex: "male", contexts: "" },
  });

  async function makeRx(patientId: string | null, claim: boolean, tag: string) {
    const rx = await db.prescription.create({
      data: {
        rawText: `QR-TEST-${tag} Tab Dolo 650 - 1-0-1`,
        verdict: "confirm_queue",
        confidence: 0.5,
        extractionJson: JSON.stringify({ lines: [{ raw: `Tab Dolo 650 - 1-0-1`, confidence: 0.5 }], engine: "test" }),
        findingsJson: "[]",
        engineSnapshot: "test",
        patientId,
        claimedAt: claim ? new Date() : null,
      },
    });
    return rx;
  }

  const p1 = await makeRx(patientA.id, true, "PENDING");
  const p2 = await makeRx(patientA.id, true, "RESOLVED");
  const p3 = await makeRx(patientA.id, true, "NOROW");
  const p4 = await makeRx(patientA.id, true, "RESOLVED-ASSIGN");
  const p5 = await makeRx(patientB.id, true, "FOREIGN");
  const p6 = await makeRx(null, false, "UNCLAIMED");
  const p7 = await makeRx(patientA.id, true, "ESCALATION");
  const p8 = await makeRx(patientA.id, true, "RESOLVED-RECORD");
  rxPending = p1.id;
  rxResolved = p2.id;
  rxNoRow = p3.id;
  rxResolvedAssign = p4.id;
  rxForeign = p5.id;
  rxUnclaimed = p6.id;
  rxEscalation = p7.id;
  rxResolvedRecord = p8.id;

  await db.confirmQueueItem.create({ data: { prescriptionId: rxPending, fieldIndex: 1, rawText: "Dolo", state: "pending" } });
  await db.confirmQueueItem.create({ data: { prescriptionId: rxResolved, fieldIndex: 1, rawText: "Dolo", state: "confirmed" } });
  await db.confirmQueueItem.create({ data: { prescriptionId: rxResolvedAssign, fieldIndex: 1, rawText: "Dolo", state: "pending" } });
  await db.confirmQueueItem.create({ data: { prescriptionId: rxForeign, fieldIndex: 1, rawText: "Dolo", state: "pending" } });
  await db.confirmQueueItem.create({ data: { prescriptionId: rxUnclaimed, fieldIndex: 1, rawText: "Dolo", state: "pending" } });
  await db.confirmQueueItem.create({ data: { prescriptionId: rxEscalation, fieldIndex: 1, rawText: "Dolo", state: "pending" } });
  await db.confirmQueueItem.create({ data: { prescriptionId: rxResolvedRecord, fieldIndex: 1, rawText: "Dolo", state: "pending" } });
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("queue assignment", () => {
  test("assigns a pending item to a same-organisation clinical reviewer", async () => {
    const res = await svc.assignQueueItem(O, { prescriptionId: rxPending, fieldIndex: 1, assigneeId: reviewerA.id });
    expect(res).toEqual({ ok: true, assignedToId: reviewerA.id });
    const row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxPending, fieldIndex: 1 } },
    });
    expect(row!.assignedToId).toBe(reviewerA.id);
    // Queue status exposes the assignee; the item is STILL pending/blocking.
    const status = await queueStatus(rxPending);
    expect(status.items[0].assignedToId).toBe(reviewerA.id);
    expect(status.pending).toBe(1);
    expect(status.blocked).toBe(true);
  });

  test("the assignment audit row names the organisation and the authenticated actor", async () => {
    const row = await db.auditLog.findFirst({
      where: { action: "queue.assigned", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(row).not.toBeNull();
    expect(row!.actorId).toBe(ownerA.id);
    expect(JSON.parse(row!.metaJson)).toMatchObject({ prescriptionId: rxPending, fieldIndex: 1, assigneeId: reviewerA.id });
  });

  test("unassigning (assigneeId null) clears the assignee", async () => {
    expect(await svc.assignQueueItem(O, { prescriptionId: rxPending, fieldIndex: 1, assigneeId: null })).toEqual({
      ok: true,
      assignedToId: null,
    });
    const row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxPending, fieldIndex: 1 } },
    });
    expect(row!.assignedToId).toBeNull();
  });

  test("refuses an assignee from another organisation", async () => {
    const res = await svc.assignQueueItem(O, { prescriptionId: rxPending, fieldIndex: 1, assigneeId: reviewerB.id });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(422);
      expect(res.error).toBe("assignee is not a clinical reviewer in this organisation");
    }
  });

  test("refuses same-organisation users without clinical_write (viewer, caregiver)", async () => {
    for (const id of [viewerA.id, caregiverA.id]) {
      const res = await svc.assignQueueItem(O, { prescriptionId: rxPending, fieldIndex: 1, assigneeId: id });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.status).toBe(422);
    }
  });

  test("refuses an unknown assignee id with the same 422 answer", async () => {
    const res = await svc.assignQueueItem(O, { prescriptionId: rxPending, fieldIndex: 1, assigneeId: "not-a-user-id" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(422);
  });

  test("a foreign prescription is the same 404 as a missing queue row", async () => {
    const foreign = await svc.assignQueueItem(O, { prescriptionId: rxForeign, fieldIndex: 1, assigneeId: reviewerA.id });
    const missingRow = await svc.assignQueueItem(O, { prescriptionId: rxNoRow, fieldIndex: 1, assigneeId: reviewerA.id });
    const missingRx = await svc.assignQueueItem(O, { prescriptionId: "no-such-prescription", fieldIndex: 1, assigneeId: reviewerA.id });
    for (const res of [foreign, missingRow, missingRx]) {
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.status).toBe(404);
        expect(res.error).toBe(svc.QUEUE_ITEM_NOT_FOUND);
      }
    }
  });

  test("an unclaimed prescription (patientId + claimedAt null) is out of scope", async () => {
    const res = await svc.assignQueueItem(O, { prescriptionId: rxUnclaimed, fieldIndex: 1, assigneeId: reviewerA.id });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(404);
      expect(res.error).toBe(svc.QUEUE_ITEM_NOT_FOUND);
    }
  });

  test("a resolved queue item cannot be assigned (409)", async () => {
    const res = await svc.assignQueueItem(O, { prescriptionId: rxResolved, fieldIndex: 1, assigneeId: reviewerA.id });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(409);
  });

  test("invalid input is a 400", async () => {
    const cases = [
      { prescriptionId: "", fieldIndex: 1, assigneeId: null },
      { prescriptionId: rxPending, fieldIndex: -1, assigneeId: null },
      { prescriptionId: rxPending, fieldIndex: 1.5, assigneeId: null },
      { prescriptionId: rxPending, fieldIndex: 1, assigneeId: 7 },
    ];
    for (const input of cases) {
      const res = await svc.assignQueueItem(O, input);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.status).toBe(400);
    }
  });

  test("a clinical reviewer (not only an owner) may assign", async () => {
    const res = await svc.assignQueueItem(R, { prescriptionId: rxResolvedAssign, fieldIndex: 1, assigneeId: reviewerA.id });
    expect(res).toEqual({ ok: true, assignedToId: reviewerA.id });
  });
});

describe("resolved review records", () => {
  test("lists a terminal decision with transition attribution and reviewer role for the served patient", async () => {
    const resolved = await resolveQueueField(rxResolvedRecord, 1, true, {
      actor: "record test",
      actorId: reviewerA.id,
      note: "approved with rationale",
    });
    expect(resolved).toEqual({ replayed: false });

    const result = await svc.listResolvedQueueRecords(R);
    expect(result.count).toBe(1);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      prescriptionId: rxResolvedRecord,
      fieldIndex: 1,
      state: "confirmed",
      actor: "record test",
      actorId: reviewerA.id,
      actorRole: "clinician",
      note: "approved with rationale",
    });
    expect(result.records[0].resolvedAt).toBeTruthy();

    expect((await svc.listResolvedQueueRecords(FOREIGN)).count).toBe(0);
  });

  test("never invents a record for a terminal row without a transition", async () => {
    const result = await svc.listResolvedQueueRecords(R);
    expect(result.records.some((record) => record.prescriptionId === rxResolved)).toBe(false);
  });

  test("resolved and escalated lists require claimedAt, like the queue itself", async () => {
    const legacyPatient = await db.patient.create({
      data: { organizationId: ORG_A, name: "QR-TEST legacy patient", ageYears: 50, sex: "male", contexts: "" },
    });
    const legacyResolved = await db.prescription.create({
      data: {
        rawText: "QR-TEST legacy resolved",
        verdict: "confirm_queue",
        confidence: 0.5,
        extractionJson: "{}",
        findingsJson: "[]",
        engineSnapshot: "test",
        patientId: legacyPatient.id,
        claimedAt: null,
      },
    });
    await db.confirmQueueItem.create({
      data: { prescriptionId: legacyResolved.id, fieldIndex: 1, rawText: "Dolo", state: "confirmed", resolvedBrand: "Dolo" },
    });
    await db.queueTransition.create({
      data: { prescriptionId: legacyResolved.id, fieldIndex: 1, fromState: "pending", toState: "confirmed", actor: "clinician", note: "done" },
    });
    const legacyEscalated = await db.prescription.create({
      data: {
        rawText: "QR-TEST legacy escalated",
        verdict: "confirm_queue",
        confidence: 0.5,
        extractionJson: "{}",
        findingsJson: "[]",
        engineSnapshot: "test",
        patientId: legacyPatient.id,
        claimedAt: null,
      },
    });
    await db.confirmQueueItem.create({
      data: {
        prescriptionId: legacyEscalated.id,
        fieldIndex: 1,
        rawText: "Dolo",
        state: "pending",
        escalatedAt: new Date(),
        escalationReason: "senior",
      },
    });
    const resolved = await svc.listResolvedQueueRecords(R);
    expect(resolved.records.some((r) => r.prescriptionId === legacyResolved.id)).toBe(false);
    const escalated = await svc.listEscalatedQueueRecords(R);
    expect(escalated.records.some((r) => r.prescriptionId === legacyEscalated.id)).toBe(false);
  });
});

describe("review comments", () => {
  test("a clinician comment is appended with the principal as author and attributed in the audit log", async () => {
    const res = await svc.addQueueComment(R, {
      prescriptionId: rxPending,
      fieldIndex: 1,
      body: "  Brand read looks like a partial Dolo; confirm strength before resolving.  ",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.comment.body).toBe("Brand read looks like a partial Dolo; confirm strength before resolving.");
      expect(res.comment.authorId).toBe(reviewerA.id);
      expect(res.comment.authorRole).toBe("clinician");
    }
    const auditRow = await db.auditLog.findFirst({
      where: { action: "queue.comment", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow).not.toBeNull();
    expect(auditRow!.actorId).toBe(reviewerA.id);
  });

  test("comments are listed oldest-first and filterable by field index", async () => {
    const second = await svc.addQueueComment(O, { prescriptionId: rxPending, fieldIndex: 1, body: "Second note." });
    expect(second.ok).toBe(true);
    const all = await svc.listQueueComments(O, rxPending);
    expect(all.count).toBe(2);
    expect(all.comments.map((c) => c.body)).toEqual([
      "Brand read looks like a partial Dolo; confirm strength before resolving.",
      "Second note.",
    ]);
    expect(all.comments[1].authorId).toBe(ownerA.id);
    expect((await svc.listQueueComments(O, rxPending, 1)).count).toBe(2);
    expect((await svc.listQueueComments(O, rxPending, 2)).count).toBe(0);
  });

  test("a comment never resolves the item or unblocks the plan", async () => {
    const status = await queueStatus(rxPending);
    expect(status.pending).toBe(1);
    expect(status.blocked).toBe(true);
  });

  test("a foreign prescription answers with an empty list and a 404 on write", async () => {
    expect(await svc.listQueueComments(O, rxForeign)).toEqual({ comments: [], count: 0 });
    expect(await svc.listQueueComments(O, "no-such-prescription")).toEqual({ comments: [], count: 0 });
    const res = await svc.addQueueComment(O, { prescriptionId: rxForeign, fieldIndex: 1, body: "should not land" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(404);
  });

  test("an unclaimed prescription cannot be commented on", async () => {
    const res = await svc.addQueueComment(O, { prescriptionId: rxUnclaimed, fieldIndex: 1, body: "should not land" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(404);
  });

  test("invalid comment bodies are refused (empty, too long, control characters)", async () => {
    for (const body of ["", "   ", "x".repeat(2001), "bad\u0000byte", 42]) {
      const res = await svc.addQueueComment(O, { prescriptionId: rxPending, fieldIndex: 1, body });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.status).toBe(400);
    }
    // nothing was written by the refused attempts
    expect((await svc.listQueueComments(O, rxPending)).count).toBe(2);
  });

  test("queue history records the resolving reviewer's user id on the transition", async () => {
    const done = await svc.assignQueueItem(O, { prescriptionId: rxResolved, fieldIndex: 1, assigneeId: null });
    expect(done.ok).toBe(false); // resolved item cannot be re-assigned
    const resolved = await resolveQueueField(rxResolvedAssign, 1, true, { actor: "test", actorId: reviewerA.id });
    expect(resolved).toEqual({ replayed: false });
    const history = await queueHistory(rxResolvedAssign);
    expect(history.length).toBe(1);
    expect(history[0].actorId).toBe(reviewerA.id);
    expect(history[0].toState).toBe("confirmed");
  });
});

describe("assignable reviewers", () => {
  test("lists only same-organisation users with clinical_write", async () => {
    const list = await svc.listAssignableReviewers(O);
    const ids = list.map((r) => r.id);
    expect(ids).toContain(reviewerA.id);
    expect(ids).toContain(ownerA.id);
    expect(ids).not.toContain(viewerA.id);
    expect(ids).not.toContain(caregiverA.id);
    expect(ids).not.toContain(reviewerB.id);
    expect(list.every((r) => typeof r.email === "string" && !("passwordHash" in r))).toBe(true);
  });

  test("clinic B's caller sees only clinic B's reviewer", async () => {
    const list = await svc.listAssignableReviewers(FOREIGN);
    expect(list.map((r) => r.id)).toEqual([reviewerB.id]);
  });
});

describe("queue escalation flag", () => {
  test("flags a pending item with a reason and audit attribution without changing state or assignment", async () => {
    const res = await svc.setQueueEscalation(R, {
      prescriptionId: rxEscalation,
      fieldIndex: 1,
      escalated: true,
      reason: "  Needs senior pharmacist review.  ",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.escalation.escalated).toBe(true);
      expect(res.escalation.escalatedById).toBe(reviewerA.id);
      expect(res.escalation.reason).toBe("Needs senior pharmacist review.");
      expect(res.escalation.escalatedAt).toBeTruthy();
    }
    const row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxEscalation, fieldIndex: 1 } },
    });
    expect(row!.state).toBe("pending");
    expect(row!.assignedToId).toBeNull();
    expect(row!.escalatedById).toBe(reviewerA.id);
    expect(row!.escalationReason).toBe("Needs senior pharmacist review.");
    expect(row!.escalatedAt).not.toBeNull();

    const auditRow = await db.auditLog.findFirst({
      where: { action: "queue.escalated", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow).not.toBeNull();
    expect(auditRow!.actorId).toBe(reviewerA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      prescriptionId: rxEscalation,
      fieldIndex: 1,
      routedToId: null,
    });

    const status = await queueStatus(rxEscalation);
    expect(status.pending).toBe(1);
    expect(status.blocked).toBe(true);
  });

  test("clearing resets the flag and records an attributed audit event", async () => {
    const res = await svc.setQueueEscalation(O, {
      prescriptionId: rxEscalation,
      fieldIndex: 1,
      escalated: false,
    });
    expect(res).toEqual({
      ok: true,
      escalation: {
        escalated: false,
        escalatedAt: null,
        escalatedById: null,
        reason: "",
        routedToId: null,
      },
    });
    const row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxEscalation, fieldIndex: 1 } },
    });
    expect(row!.escalatedAt).toBeNull();
    expect(row!.escalatedById).toBeNull();
    expect(row!.escalationReason).toBe("");
    expect(row!.state).toBe("pending");

    const auditRow = await db.auditLog.findFirst({
      where: { action: "queue.escalation_cleared", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
    });
    expect(auditRow).not.toBeNull();
    expect(auditRow!.actorId).toBe(ownerA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      prescriptionId: rxEscalation,
      fieldIndex: 1,
      routedToId: null,
    });
  });

  test("invalid escalation inputs are refused as 400 and write nothing", async () => {
    const cases = [
      { escalated: "yes", reason: "not a boolean" },
      { escalated: true },
      { escalated: true, reason: "   " },
      { escalated: true, reason: "x".repeat(1001) },
      { escalated: true, reason: "bad\u0000reason" },
    ];
    for (const input of cases) {
      const res = await svc.setQueueEscalation(R, {
        prescriptionId: rxEscalation,
        fieldIndex: 1,
        ...input,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.status).toBe(400);
    }
    const row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxEscalation, fieldIndex: 1 } },
    });
    expect(row!.escalatedAt).toBeNull();
    expect(row!.escalationReason).toBe("");
  });

  test("resolved items answer 409 and foreign/unclaimed/missing rows share the queue 404", async () => {
    const resolved = await svc.setQueueEscalation(R, {
      prescriptionId: rxResolved,
      fieldIndex: 1,
      escalated: true,
      reason: "too late",
    });
    expect(resolved.ok).toBe(false);
    if (!resolved.ok) expect(resolved.status).toBe(409);

    for (const prescriptionId of [rxForeign, rxUnclaimed, rxNoRow, "no-such-prescription"]) {
      const res = await svc.setQueueEscalation(R, {
        prescriptionId,
        fieldIndex: 1,
        escalated: true,
        reason: "must not land",
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.status).toBe(404);
        expect(res.error).toBe(svc.QUEUE_ITEM_NOT_FOUND);
      }
    }
  });
});

describe("thin route wiring (guard runs; validation answers)", () => {
  test("POST /api/queue/assign with an empty body is a 400 after the gate", async () => {
    const { POST } = await import("@/app/api/queue/assign/route");
    const res = await POST(
      new Request("http://localhost/api/queue/assign", { method: "POST", body: "{}", headers: { "content-type": "application/json" } }) as never,
    );
    expect(res.status).toBe(400);
  });

  test("POST /api/queue/comment with an empty body and GET without an id are 400s", async () => {
    const { GET, POST } = await import("@/app/api/queue/comment/route");
    const post = await POST(
      new Request("http://localhost/api/queue/comment", { method: "POST", body: "{}", headers: { "content-type": "application/json" } }) as never,
    );
    expect(post.status).toBe(400);
    const get = await GET(new Request("http://localhost/api/queue/comment") as never);
    expect(get.status).toBe(400);
  });

  test("POST /api/queue/escalate with an empty body is a 400 after the gate", async () => {
    const { POST } = await import("@/app/api/queue/escalate/route");
    const res = await POST(
      new Request("http://localhost/api/queue/escalate", { method: "POST", body: "{}", headers: { "content-type": "application/json" } }) as never,
    );
    expect(res.status).toBe(400);
  });

  test("GET /api/queue/reviewers answers 200 with an envelope (thin wrapper)", async () => {
    const { GET } = await import("@/app/api/queue/reviewers/route");
    const res = await GET();
    const body = (await res.json()) as { ok: boolean; data?: { reviewers: unknown[]; count: number } };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.data!.reviewers)).toBe(true);
  });

  test("GET /api/queue/resolved answers with an envelope after the gate", async () => {
    const { GET } = await import("@/app/api/queue/resolved/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; data?: { records: unknown[]; count: number } };
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.data!.records)).toBe(true);
    expect(body.data!.count).toBe(0);
  });
});

describe("escalated review list", () => {
  test("lists pending escalated items for the served patient with escalator role, scoped to the org", async () => {
    const flag = await svc.setQueueEscalation(R, {
      prescriptionId: rxEscalation,
      fieldIndex: 1,
      escalated: true,
      reason: "needs senior review",
    });
    expect(flag.ok).toBe(true);

    const result = await svc.listEscalatedQueueRecords(R);
    expect(result.count).toBe(1);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      prescriptionId: rxEscalation,
      fieldIndex: 1,
      rawText: "Dolo",
      escalatedById: reviewerA.id,
      escalatedByRole: "clinician",
      reason: "needs senior review",
    });
    expect(result.records[0].escalatedAt).toBeTruthy();

    // Another organisation sees nothing.
    expect((await svc.listEscalatedQueueRecords(FOREIGN)).count).toBe(0);

    // Clearing the flag removes it from the list.
    await svc.setQueueEscalation(O, {
      prescriptionId: rxEscalation,
      fieldIndex: 1,
      escalated: false,
    });
    expect((await svc.listEscalatedQueueRecords(R)).count).toBe(0);
  });

  test("a resolved row with a retained flag is not listed, and the read never changes queue state", async () => {
    await svc.setQueueEscalation(R, {
      prescriptionId: rxEscalation,
      fieldIndex: 1,
      escalated: true,
      reason: "escalated then resolved",
    });
    const resolved = await resolveQueueField(rxEscalation, 1, true, {
      actor: "escalated test",
      actorId: reviewerA.id,
    });
    expect(resolved).toEqual({ replayed: false });
    // pending-only: a terminal row is a resolved record, not an escalated case
    expect((await svc.listEscalatedQueueRecords(R)).count).toBe(0);
    const row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxEscalation, fieldIndex: 1 } },
    });
    expect(row!.state).toBe("confirmed");
    expect(row!.escalatedAt).not.toBeNull(); // flag retained, list simply excludes it
  });

  test("GET /api/queue/escalated answers with an envelope after the gate", async () => {
    const { GET } = await import("@/app/api/queue/escalated/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; data?: { records: unknown[]; count: number } };
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.data!.records)).toBe(true);
    expect(body.data!.count).toBe(0);
  });
});

describe("escalation routing (P5-2)", () => {
  let rxRoute: string;
  let disabledReviewer: { id: string };

  beforeAll(async () => {
    const patient = await db.patient.findFirst({
      where: { organizationId: ORG_A, name: "QR-TEST patient A" },
      select: { id: true },
    });
    const rx = await db.prescription.create({
      data: {
        rawText: "QR-TEST-ROUTE Tab Dolo 650 - 1-0-1",
        verdict: "confirm_queue",
        confidence: 0.5,
        extractionJson: "{}",
        findingsJson: "[]",
        engineSnapshot: "test",
        patientId: patient!.id,
        claimedAt: new Date(),
      },
      select: { id: true },
    });
    rxRoute = rx.id;
    await db.confirmQueueItem.create({
      data: { prescriptionId: rxRoute, fieldIndex: 1, rawText: "Dolo", state: "pending" },
    });
    disabledReviewer = await db.user.create({
      data: {
        organizationId: ORG_A,
        email: "qr.disabled.reviewer@example.invalid",
        passwordHash: "scrypt$32768$8$1$AA==$AA==",
        role: "clinician",
        disabledAt: new Date(),
      },
      select: { id: true },
    });
  }, 30_000);

  test("routes an escalation to a same-organisation clinical reviewer; the list exposes the routed role and the audit the id", async () => {
    const res = await svc.setQueueEscalation(R, {
      prescriptionId: rxRoute,
      fieldIndex: 1,
      escalated: true,
      reason: "senior review please",
      routeToId: ownerA.id,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.escalation.routedToId).toBe(ownerA.id);
      expect(res.escalation.escalated).toBe(true);
      expect(res.escalation.escalatedById).toBe(reviewerA.id);
    }
    const row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxRoute, fieldIndex: 1 } },
    });
    expect(row!.escalatedToId).toBe(ownerA.id);
    expect(row!.state).toBe("pending"); // routing never resolves or blocks differently

    const result = await svc.listEscalatedQueueRecords(R);
    const record = result.records.find((r) => r.prescriptionId === rxRoute);
    expect(record).toBeTruthy();
    expect(record!.routedToId).toBe(ownerA.id);
    expect(record!.routedToRole).toBe("owner");
    expect(record!.escalatedByRole).toBe("clinician");

    const audits = await db.auditLog.findMany({
      where: { action: "queue.escalated", organizationId: ORG_A },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    expect(
      audits.some((a) => {
        const meta = JSON.parse(a.metaJson) as { routedToId?: string };
        return meta.routedToId === ownerA.id;
      }),
    ).toBe(true);
  });

  test("re-escalating without a route clears the previous route; clearing the escalation clears the route too", async () => {
    const reEscalated = await svc.setQueueEscalation(R, {
      prescriptionId: rxRoute,
      fieldIndex: 1,
      escalated: true,
      reason: "second look",
    });
    expect(reEscalated.ok).toBe(true);
    if (reEscalated.ok) expect(reEscalated.escalation.routedToId).toBeNull();
    let row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxRoute, fieldIndex: 1 } },
    });
    expect(row!.escalatedToId).toBeNull();

    const routedAgain = await svc.setQueueEscalation(R, {
      prescriptionId: rxRoute,
      fieldIndex: 1,
      escalated: true,
      reason: "route to a peer",
      routeToId: reviewerA.id,
    });
    expect(routedAgain.ok).toBe(true);
    if (routedAgain.ok) expect(routedAgain.escalation.routedToId).toBe(reviewerA.id);

    const cleared = await svc.setQueueEscalation(O, {
      prescriptionId: rxRoute,
      fieldIndex: 1,
      escalated: false,
    });
    expect(cleared.ok).toBe(true);
    if (cleared.ok) expect(cleared.escalation.routedToId).toBeNull();
    row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxRoute, fieldIndex: 1 } },
    });
    expect(row!.escalatedToId).toBeNull();
    expect(row!.escalatedAt).toBeNull();
  });

  test("routeToId validation: non-reviewers, foreign, disabled and malformed ids are refused and write nothing", async () => {
    const cases: { routeToId: unknown; status: number }[] = [
      { routeToId: viewerA.id, status: 422 },
      { routeToId: caregiverA.id, status: 422 },
      { routeToId: reviewerB.id, status: 422 }, // another organisation
      { routeToId: disabledReviewer.id, status: 422 },
      { routeToId: "no-such-user-id", status: 422 },
      { routeToId: 123, status: 400 },
      { routeToId: "", status: 400 },
      { routeToId: "x".repeat(65), status: 400 },
    ];
    for (const c of cases) {
      const res = await svc.setQueueEscalation(R, {
        prescriptionId: rxRoute,
        fieldIndex: 1,
        escalated: true,
        reason: "must not land",
        routeToId: c.routeToId,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.status).toBe(c.status);
    }
    const row = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxRoute, fieldIndex: 1 } },
    });
    expect(row!.escalatedToId).toBeNull();
    expect(row!.escalatedAt).toBeNull();
    expect(row!.escalationReason).toBe("");
  });
});
