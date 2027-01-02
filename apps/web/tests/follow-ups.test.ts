/**
 * Follow-up workflow (P5-20).
 *
 * Pins: create/list/resolve organisation-scoped and clinical-only; a default
 * status `open`; `dueAt` accepted as YYYY-MM-DD (09:00 UTC) or ISO; resolution
 * marks done/cancelled once and audits ids/status only (no free text); foreign
 * or missing patient/follow-up is one 404; invalid input 400; viewers 403;
 * thin routes 400.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-followups-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const fu = await import("@/lib/follow-ups");

type Principal = import("@/lib/session").Principal;
function principal(userId: string, role: Principal["role"], organizationId: string): Principal {
  return { authenticated: true, userId, role, organizationId };
}

const ORG_A = "org_fu_a";
const ORG_B = "org_fu_b";

let clinicianA: { id: string };
let viewerA: { id: string };
let clinicianB: { id: string };
let patientA: { id: string };
let patientB: { id: string };
let R: Principal;
let V: Principal;
let FR: Principal;

async function cleanup() {
  await db.followUp.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.auditLog.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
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
  await db.organization.create({ data: { id: ORG_A, name: "Follow-up org A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Follow-up org B" } });
  clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "fu.clin.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  viewerA = await db.user.create({
    data: { organizationId: ORG_A, email: "fu.viewer.a@example.invalid", passwordHash: "x", role: "viewer" },
    select: { id: true },
  });
  clinicianB = await db.user.create({
    data: { organizationId: ORG_B, email: "fu.clin.b@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  patientA = await db.patient.create({
    data: { organizationId: ORG_A, name: "FU patient A", ageYears: 50, sex: "female", contexts: "" },
    select: { id: true },
  });
  patientB = await db.patient.create({
    data: { organizationId: ORG_B, name: "FU patient B", ageYears: 52, sex: "male", contexts: "" },
    select: { id: true },
  });
  R = principal(clinicianA.id, "clinician", ORG_A);
  V = principal(viewerA.id, "viewer", ORG_A);
  FR = principal(clinicianB.id, "clinician", ORG_B);
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("follow-up workflow", () => {
  test("creates a follow-up (default open, YYYY-MM-DD due date at 09:00 UTC) and audits it", async () => {
    const plain = await fu.createFollowUp(R, {
      patientId: patientA.id,
      reason: "  Call to review side effects  ",
    });
    expect(plain.followUp.status).toBe("open");
    expect(plain.followUp.dueAt).toBeNull();
    expect(plain.followUp.reason).toBe("Call to review side effects");
    expect(plain.followUp.createdById).toBe(clinicianA.id);
    expect(plain.followUp.createdByRole).toBe("clinician");

    const dated = await fu.createFollowUp(R, {
      patientId: patientA.id,
      reason: "Check adherence next week",
      dueAt: "2027-01-15",
    });
    expect(dated.followUp.dueAt).toBe("2027-01-15T09:00:00.000Z");

    const row = await db.followUp.findUnique({ where: { id: dated.followUp.id } });
    expect(row?.organizationId).toBe(ORG_A);
    expect(row?.patientId).toBe(patientA.id);

    const audits = await db.auditLog.findMany({
      where: { action: "followup.created", organizationId: ORG_A },
    });
    expect(audits).toHaveLength(2);
    const datedAudit = audits.find((a) => JSON.parse(a.metaJson).followUpId === dated.followUp.id)!;
    expect(datedAudit.actorId).toBe(clinicianA.id);
    expect(JSON.parse(datedAudit.metaJson)).toEqual({
      followUpId: dated.followUp.id,
      patientId: patientA.id,
      dueAt: "2027-01-15T09:00:00.000Z",
    });
    // No free-text reason in the audit metadata.
    expect(datedAudit.metaJson).not.toContain("adherence");
  });

  test("lists newest first with per-status counts and a status filter", async () => {
    const list = await fu.listFollowUps(R, { patientId: patientA.id });
    expect(list.followUps).toHaveLength(2);
    expect(list.counts).toEqual({ open: 2, done: 0, cancelled: 0 });

    const one = list.followUps[0];
    const resolved = await fu.resolveFollowUp(R, {
      followUpId: one.id,
      status: "done",
      note: "  patient reached, no issues  ",
    });
    expect(resolved.followUp.status).toBe("done");
    expect(resolved.followUp.outcomeNote).toBe("patient reached, no issues");
    expect(resolved.followUp.completedById).toBe(clinicianA.id);
    expect(resolved.followUp.completedByRole).toBe("clinician");
    expect(resolved.followUp.completedAt).toBeTruthy();

    const after = await fu.listFollowUps(R, { patientId: patientA.id });
    expect(after.counts).toEqual({ open: 1, done: 1, cancelled: 0 });
    const openOnly = await fu.listFollowUps(R, { patientId: patientA.id, status: "open" });
    expect(openOnly.followUps).toHaveLength(1);
    expect(openOnly.followUps[0].status).toBe("open");
    // Counts describe the whole patient, never just the filtered page.
    expect(openOnly.counts).toEqual({ open: 1, done: 1, cancelled: 0 });
    const doneOnly = await fu.listFollowUps(R, { patientId: patientA.id, status: "done" });
    expect(doneOnly.followUps).toHaveLength(1);
    expect(doneOnly.counts).toEqual({ open: 1, done: 1, cancelled: 0 });

    const auditRow = await db.auditLog.findFirst({
      where: { action: "followup.resolved", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(auditRow?.actorId).toBe(clinicianA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      followUpId: one.id,
      patientId: patientA.id,
      status: "done",
    });
    expect(auditRow!.metaJson).not.toContain("reached");
  });

  test("dueAt range is checked in UTC at the 2000/2100 boundary years", async () => {
    const edgePatient = await db.patient.create({
      data: { organizationId: ORG_A, name: "FU boundary patient", ageYears: 40, sex: "male", contexts: "" },
      select: { id: true },
    });
    const high = await fu.createFollowUp(R, {
      patientId: edgePatient.id,
      reason: "UTC upper boundary",
      dueAt: "2100-12-31T20:00:00Z",
    });
    expect(high.followUp.dueAt).toBe("2100-12-31T20:00:00.000Z");
    const low = await fu.createFollowUp(R, {
      patientId: edgePatient.id,
      reason: "UTC lower boundary",
      dueAt: "2000-01-01T00:00:00Z",
    });
    expect(low.followUp.dueAt).toBe("2000-01-01T00:00:00.000Z");
    const early = await fu
      .createFollowUp(R, { patientId: edgePatient.id, reason: "too early", dueAt: "1999-12-31T22:00:00Z" })
      .catch((e) => e);
    expect(early).toBeInstanceOf(fu.FollowUpError);
    expect(early.status).toBe(400);
  });

  test("resolution is one-shot: a second resolve is 409; cancel works; unknown ids 404", async () => {
    const open = (await fu.listFollowUps(R, { patientId: patientA.id, status: "open" })).followUps[0];
    const cancelled = await fu.resolveFollowUp(R, { followUpId: open.id, status: "cancelled" });
    expect(cancelled.followUp.status).toBe("cancelled");
    expect(cancelled.followUp.completedAt).toBeTruthy();
    const repeat = await fu
      .resolveFollowUp(R, { followUpId: open.id, status: "done" })
      .catch((e) => e);
    expect(repeat.status).toBe(409);

    const missing = await fu
      .resolveFollowUp(R, { followUpId: "no-such-followup", status: "done" })
      .catch((e) => e);
    expect(missing.status).toBe(404);
    const foreign = await fu
      .resolveFollowUp(FR, { followUpId: open.id, status: "done" })
      .catch((e) => e);
    expect(foreign.status).toBe(404);
  });

  test("refuses invalid input 400, foreign patients 404 and viewers 403", async () => {
    const cases: { input: Record<string, unknown>; status: number }[] = [
      { input: { patientId: patientA.id, reason: "" }, status: 400 },
      { input: { patientId: patientA.id, reason: "   " }, status: 400 },
      { input: { patientId: patientA.id, reason: "x".repeat(201) }, status: 400 },
      { input: { patientId: patientA.id, reason: "bad\u0000reason" }, status: 400 },
      { input: { patientId: patientA.id, reason: "ok", dueAt: "not-a-date" }, status: 400 },
      { input: { patientId: patientA.id, reason: "ok", dueAt: "1999-01-01" }, status: 400 },
      { input: { patientId: "bad", reason: "ok" }, status: 400 },
      { input: { patientId: patientA.id, reason: "ok", dueAt: 123 }, status: 400 },
    ];
    for (const c of cases) {
      const err = await fu.createFollowUp(R, c.input).catch((e) => e);
      expect(err).toBeInstanceOf(fu.FollowUpError);
      expect(err.status).toBe(c.status);
    }
    const foreignCreate = await fu
      .createFollowUp(R, { patientId: patientB.id, reason: "must not land" })
      .catch((e) => e);
    expect(foreignCreate.status).toBe(404);
    const foreignList = await fu.listFollowUps(R, { patientId: patientB.id }).catch((e) => e);
    expect(foreignList.status).toBe(404);
    const badStatus = await fu
      .listFollowUps(R, { patientId: patientA.id, status: "whatever" })
      .catch((e) => e);
    expect(badStatus.status).toBe(400);
    const longNote = await fu
      .resolveFollowUp(R, { followUpId: "x", status: "done", note: "y".repeat(281) })
      .catch((e) => e);
    expect(longNote.status).toBe(400);
    const badResolution = await fu
      .resolveFollowUp(R, { followUpId: "x", status: "open" })
      .catch((e) => e);
    expect(badResolution.status).toBe(400);

    const viewerCreate = await fu
      .createFollowUp(V, { patientId: patientA.id, reason: "no" })
      .catch((e) => e);
    expect(viewerCreate.status).toBe(403);
    const viewerList = await fu.listFollowUps(V, { patientId: patientA.id }).catch((e) => e);
    expect(viewerList.status).toBe(403);

    // Org B sees only its own (empty) list for its own patient.
    const bList = await fu.listFollowUps(FR, { patientId: patientB.id });
    expect(bList.followUps).toHaveLength(0);
  });

  test("thin routes: GET without patientId, POST and resolve with empty bodies answer 400", async () => {
    const { GET, POST } = await import("@/app/api/follow-ups/route");
    const { POST: RESOLVE } = await import("@/app/api/follow-ups/resolve/route");
    const get = await GET(new Request("http://localhost/api/follow-ups") as never);
    expect(get.status).toBe(400);
    const post = await POST(
      new Request("http://localhost/api/follow-ups", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }) as never,
    );
    expect(post.status).toBe(400);
    const resolve = await RESOLVE(
      new Request("http://localhost/api/follow-ups/resolve", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }) as never,
    );
    expect(resolve.status).toBe(400);
  });
});
