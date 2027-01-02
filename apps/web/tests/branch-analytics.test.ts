/**
 * Per-branch operational analytics (P5-12, extends P5-3 over P5-10 assignment).
 *
 * Pins: branch rows listed alphabetically including empty branches; patient
 * counts by `Patient.branchId`; pending vs escalated open reviews; resolved in
 * window with turnaround measured only from matching append-only transitions;
 * the `unassigned` bucket (no branch, or a foreign branch id never silently
 * dropped); organisation isolation; window clamp; route envelope.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-branch-analytics-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const analytics = await import("@/lib/org-analytics");

const ORG_A = "org_ba_a";
const ORG_B = "org_ba_b";

let north: { id: string };
let south: { id: string };
let east: { id: string };
let northB: { id: string };

async function cleanup() {
  const orgIds = [ORG_A, ORG_B];
  const patients = await db.patient.findMany({ where: { organizationId: { in: orgIds } }, select: { id: true } });
  const patientIds = patients.map((p) => p.id);
  const prescriptions = await db.prescription.findMany({
    where: { patientId: { in: patientIds } },
    select: { id: true },
  });
  const rxIds = prescriptions.map((p) => p.id);
  if (rxIds.length) {
    await db.queueTransition.deleteMany({ where: { prescriptionId: { in: rxIds } } });
    await db.confirmQueueItem.deleteMany({ where: { prescriptionId: { in: rxIds } } });
    await db.prescription.deleteMany({ where: { id: { in: rxIds } } });
  }
  await db.patient.deleteMany({ where: { organizationId: { in: orgIds } } });
  await db.branch.deleteMany({ where: { organizationId: { in: orgIds } } });
  await db.organization.deleteMany({ where: { id: { in: orgIds } } });
}

async function mkPatient(org: string, name: string, branchId: string | null) {
  return db.patient.create({
    data: { organizationId: org, name, branchId },
    select: { id: true },
  });
}

async function mkRx(patientId: string, createdAt: Date) {
  return db.prescription.create({
    data: {
      rawText: "BA-TEST rx",
      verdict: "confirm_queue",
      confidence: 0.5,
      extractionJson: "{}",
      findingsJson: "{}",
      engineSnapshot: "test",
      patientId,
      claimedAt: createdAt,
      createdAt,
    },
    select: { id: true },
  });
}

async function mkPending(rxId: string, escalated: boolean) {
  return db.confirmQueueItem.create({
    data: {
      prescriptionId: rxId,
      fieldIndex: 0,
      rawText: "x",
      state: "pending",
      ...(escalated ? { escalatedAt: new Date(), escalationReason: "senior review" } : {}),
    },
    select: { id: true },
  });
}

async function mkResolved(rxId: string, state: "confirmed" | "rejected", createdAt: Date, resolvedAt: Date) {
  await db.confirmQueueItem.create({
    data: {
      prescriptionId: rxId,
      fieldIndex: 0,
      rawText: "x",
      state,
      createdAt,
      updatedAt: resolvedAt,
    },
  });
  await db.queueTransition.create({
    data: {
      prescriptionId: rxId,
      fieldIndex: 0,
      fromState: "pending",
      toState: state,
      createdAt: resolvedAt,
    },
  });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Branch analytics A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Branch analytics B" } });
  north = await db.branch.create({ data: { organizationId: ORG_A, name: "North" }, select: { id: true } });
  south = await db.branch.create({ data: { organizationId: ORG_A, name: "South" }, select: { id: true } });
  east = await db.branch.create({ data: { organizationId: ORG_A, name: "East" }, select: { id: true } });
  northB = await db.branch.create({ data: { organizationId: ORG_B, name: "North" }, select: { id: true } });

  const now = new Date();
  const pNorth = await mkPatient(ORG_A, "North patient", north.id);
  const pSouth1 = await mkPatient(ORG_A, "South patient 1", south.id);
  const pSouth2 = await mkPatient(ORG_A, "South patient 2", south.id);
  const pNone = await mkPatient(ORG_A, "Unassigned patient", null);
  // A patient whose branchId points at another organisation's branch (data
  // anomaly): must land in unassigned, never be dropped or leak a foreign name.
  const pForeignBranch = await mkPatient(ORG_A, "Anomaly patient", northB.id);
  const pB = await mkPatient(ORG_B, "Org B patient", northB.id);

  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const rxNorth = await mkRx(pNorth.id, hourAgo);
  const rxSouth = await mkRx(pSouth1.id, hourAgo);
  const rxNone = await mkRx(pNone.id, hourAgo);
  const rxB = await mkRx(pB.id, hourAgo);

  await mkPending(rxNorth.id, false);
  await mkPending(rxSouth.id, true);
  await mkPending(rxNone.id, false);
  await mkPending(rxB.id, false);

  // North: confirmed after 10 minutes. South: rejected after 20 minutes.
  // Separate prescriptions: the (prescriptionId, fieldIndex) pair is unique.
  const rxNorthResolved = await mkRx(pNorth.id, hourAgo);
  const rxSouthResolved = await mkRx(pSouth1.id, hourAgo);
  await mkResolved(
    rxNorthResolved.id,
    "confirmed",
    new Date(now.getTime() - 30 * 60 * 1000),
    new Date(now.getTime() - 20 * 60 * 1000),
  );
  await mkResolved(
    rxSouthResolved.id,
    "rejected",
    new Date(now.getTime() - 40 * 60 * 1000),
    new Date(now.getTime() - 20 * 60 * 1000),
  );
  void pSouth2;
  void east;
  void pForeignBranch;
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("getBranchAnalytics", () => {
  test("splits patients, open, escalated and resolved counts by branch with an unassigned bucket", async () => {
    const result = await analytics.getBranchAnalytics(ORG_A);
    expect(result.organizationId).toBe(ORG_A);
    expect(result.windowDays).toBe(30);
    // alphabetical, includes the empty "East" branch
    expect(result.branches.map((b) => b.name)).toEqual(["East", "North", "South"]);
    const by = Object.fromEntries(result.branches.map((b) => [b.name, b]));

    expect(by.East.patients).toBe(0);
    expect(by.East.openReviews).toBe(0);
    expect(by.East.resolvedInWindow).toBe(0);
    expect(by.East.turnaround).toEqual({ samples: 0, medianMs: null, meanMs: null, p90Ms: null });

    expect(by.North.patients).toBe(1);
    expect(by.North.openReviews).toBe(1);
    expect(by.North.escalatedOpen).toBe(0);
    expect(by.North.resolvedInWindow).toBe(1);
    expect(by.North.turnaround.samples).toBe(1);
    expect(by.North.turnaround.medianMs).toBe(10 * 60 * 1000);

    expect(by.South.patients).toBe(2);
    expect(by.South.openReviews).toBe(1);
    expect(by.South.escalatedOpen).toBe(1);
    expect(by.South.resolvedInWindow).toBe(1);
    expect(by.South.turnaround.medianMs).toBe(20 * 60 * 1000);

    // No branch (1) + foreign-branch anomaly (1) both land in unassigned.
    expect(result.unassigned.patients).toBe(2);
    expect(result.unassigned.openReviews).toBe(1);
    expect(result.unassigned.escalatedOpen).toBe(0);
    expect(result.unassigned.resolvedInWindow).toBe(0);
  });

  test("is organisation-scoped: the other organisation's branch and patient never appear", async () => {
    const result = await analytics.getBranchAnalytics(ORG_B);
    expect(result.branches).toHaveLength(1);
    expect(result.branches[0].name).toBe("North");
    expect(result.branches[0].branchId).toBe(northB.id);
    expect(result.branches[0].patients).toBe(1);
    expect(result.branches[0].openReviews).toBe(1);
    expect(result.unassigned.patients).toBe(0);
    expect(result.unassigned.openReviews).toBe(0);
    // Org A's totals are not visible from org B's call (and vice versa).
    const a = await analytics.getBranchAnalytics(ORG_A);
    expect(a.branches.some((b) => b.branchId === northB.id)).toBe(false);
  });

  test("window clamp: an out-of-window resolution is excluded at 30 days and included at 60", async () => {
    const old = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    const oldPatient = await mkPatient(ORG_A, "Old resolved", east.id);
    const oldRx = await mkRx(oldPatient.id, old);
    await mkResolved(oldRx.id, "confirmed", old, old);
    const d30 = await analytics.getBranchAnalytics(ORG_A);
    expect(d30.branches.find((b) => b.name === "East")!.resolvedInWindow).toBe(0);
    const d60 = await analytics.getBranchAnalytics(ORG_A, { days: 60 });
    expect(d60.branches.find((b) => b.name === "East")!.resolvedInWindow).toBe(1);
    // non-numeric / out-of-range days fall back / clamp like the org analytics
    expect((await analytics.getBranchAnalytics(ORG_A, { days: 0 })).windowDays).toBe(30);
    expect((await analytics.getBranchAnalytics(ORG_A, { days: "abc" })).windowDays).toBe(30);
    expect((await analytics.getBranchAnalytics(ORG_A, { days: 9999 })).windowDays).toBe(365);
  });

  test("a resolved row without a matching transition contributes no turnaround sample", async () => {
    const now = new Date();
    const p = await mkPatient(ORG_A, "No transition patient", east.id);
    const rx = await mkRx(p.id, now);
    await db.confirmQueueItem.create({
      data: { prescriptionId: rx.id, fieldIndex: 0, rawText: "x", state: "confirmed", createdAt: now, updatedAt: now },
    });
    const result = await analytics.getBranchAnalytics(ORG_A);
    const eastRow = result.branches.find((b) => b.name === "East")!;
    expect(eastRow.resolvedInWindow).toBe(1); // only the in-window row; the 45-day-old one is outside 30 days
    expect(eastRow.turnaround.samples).toBe(0); // resolved, but no matching transition → no sample
  });

  test("GET /api/analytics/branches answers with an envelope and clamps days", async () => {
    const { GET } = await import("@/app/api/analytics/branches/route");
    const res = await GET(new Request("http://localhost/api/analytics/branches?days=xyz") as never);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data?: { analytics: { organizationId: string; windowDays: number; branches: unknown[] } };
    };
    expect(body.ok).toBe(true);
    expect(body.data!.analytics.organizationId).toBe("org_demo");
    expect(body.data!.analytics.windowDays).toBe(30);
    expect(Array.isArray(body.data!.analytics.branches)).toBe(true);
  });
});

describe("branch analytics CSV export", () => {
  test("serialises meta, branch and unassigned rows in the stable four-column CSV and neutralises formula-like names", async () => {
    const tricky = await db.branch.create({
      data: { organizationId: ORG_A, name: "=SUM(A1,B1)" },
      select: { id: true },
    });
    try {
      const result = await analytics.getBranchAnalytics(ORG_A);
      const csv = analytics.branchAnalyticsCsv(result);
      expect(csv.startsWith("section,metric,key,value\r\n")).toBe(true);
      expect(csv).toContain(`meta,organizationId,,${ORG_A}\r\n`);
      expect(csv).toContain("meta,windowDays,,30\r\n");
      expect(csv).toContain(`branch,name,${north.id},North\r\n`);
      expect(csv).toContain(`branch,patients,${north.id},1\r\n`);
      expect(csv).toContain(`branch,openReviews,${north.id},1\r\n`);
      expect(csv).toContain(`branch,turnaroundMedianMs,${north.id},600000\r\n`);
      expect(csv).toContain(`unassigned,patients,,2\r\n`);
      // Formula-like leading character neutralised with a quote and the cell
      // quoted because it contains a comma.
      expect(csv).toContain(`branch,name,${tricky.id},"'=SUM(A1,B1)"\r\n`);
    } finally {
      await db.branch.deleteMany({ where: { id: tricky.id } });
    }
  });

  test("GET /api/analytics/branches/export returns a CSV attachment with no-store/nosniff and audits the export", async () => {
    const { GET } = await import("@/app/api/analytics/branches/export/route");
    const res = await GET(new Request("http://localhost/api/analytics/branches/export?days=30") as never);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type") ?? "").toContain("text/csv");
    expect(res.headers.get("content-disposition") ?? "").toContain("branch-analytics-org_demo.csv");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const text = await res.text();
    expect(text.startsWith("section,metric,key,value")).toBe(true);
    const auditRow = await db.auditLog.findFirst({
      where: { action: "analytics.branch_exported", organizationId: "org_demo" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(auditRow).not.toBeNull();
    expect(JSON.parse(auditRow!.metaJson)).toEqual({ windowDays: 30, format: "csv" });
  });
});
