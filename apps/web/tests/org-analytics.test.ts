/**
 * Organisation operational analytics (Phase Five F, tracker P5-3).
 *
 * Pins: window/day normalisation and clamping; turnaround statistics (median,
 * mean, p90, invalid samples dropped); counts are scoped to ONE organisation
 * (clinic B's queue, plans, alerts, doses never enter clinic A's report);
 * window filtering; zero-data shape; route wiring + fallback day count.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-org-analytics-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const analyticsMod = await import("@/lib/org-analytics");
const { getOrgAnalytics, getReviewerWorkload, normalizeWindowDays, orgAnalyticsCsv, reviewerWorkloadCsv, turnaroundStats } = analyticsMod;

const ORG_A = "org_analytics_a";
const ORG_B = "org_analytics_b";
const ORG_EMPTY = "org_analytics_empty";
const NOW = new Date("2026-06-01T12:00:00.000Z");
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);
const HASH = "scrypt$32768$8$1$AA==$AA==";
const RX_APPROVAL: Record<string, string> = {};

async function cleanup() {
  const orgs = [ORG_A, ORG_B, ORG_EMPTY];
  const patients = await db.patient.findMany({ where: { organizationId: { in: orgs } }, select: { id: true } });
  const pids = patients.map((p) => p.id);
  const plans = await db.therapyPlan.findMany({ where: { patientId: { in: pids } }, select: { id: true } });
  const planIds = plans.map((p) => p.id);
  const meds = await db.medication.findMany({ where: { planId: { in: planIds } }, select: { id: true } });
  const medIds = meds.map((m) => m.id);
  await db.dose.deleteMany({ where: { medicationId: { in: medIds } } });
  await db.medication.deleteMany({ where: { planId: { in: planIds } } });
  await db.therapyPlan.deleteMany({ where: { patientId: { in: pids } } });
  const rx = await db.prescription.findMany({ where: { patientId: { in: pids } }, select: { id: true } });
  const rids = rx.map((r) => r.id);
  await db.queueTransition.deleteMany({ where: { prescriptionId: { in: rids } } });
  await db.confirmQueueItem.deleteMany({ where: { prescriptionId: { in: rids } } });
  await db.prescription.deleteMany({ where: { patientId: { in: pids } } });
  await db.escalationEvent.deleteMany({ where: { patientId: { in: pids } } });
  await db.followUp.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.reportedMedication.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.reminderSetting.deleteMany({ where: { patientId: { in: pids } } });
  await db.caregiverLink.deleteMany({ where: { patientId: { in: pids } } });
  await db.auditLog.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.user.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.patient.deleteMany({ where: { organizationId: { in: orgs } } });
  await db.organization.deleteMany({ where: { id: { in: orgs } } });
}

async function makeRx(id: string, patientId: string, verdict: string, createdAt: Date) {
  return db.prescription.create({
    data: {
      id,
      rawText: "Org analytics fixture",
      verdict,
      confidence: 0.9,
      extractionJson: "{}",
      findingsJson: "[]",
      engineSnapshot: "test",
      patientId,
      claimedAt: createdAt,
      createdAt,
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
  for (const id of [ORG_A, ORG_B, ORG_EMPTY]) {
    await db.organization.create({ data: { id, name: `Analytics ${id}` } });
  }
  await db.user.create({
    data: { id: "u_analytics_a", organizationId: ORG_A, email: "analytics.a@example.invalid", passwordHash: HASH, role: "clinician" },
  });
  await db.user.create({
    data: { id: "u_analytics_disabled", organizationId: ORG_A, email: "analytics.disabled@example.invalid", passwordHash: HASH, role: "clinician", disabledAt: daysAgo(1) },
  });
  await db.user.create({
    data: { id: "u_analytics_viewer", organizationId: ORG_A, email: "analytics.viewer@example.invalid", passwordHash: HASH, role: "viewer" },
  });
  await db.user.create({
    data: { id: "u_analytics_b", organizationId: ORG_B, email: "analytics.b@example.invalid", passwordHash: HASH, role: "clinician" },
  });

  const pa = await db.patient.create({ data: { id: "pa_analytics", organizationId: ORG_A, name: "Analytics patient A", contexts: "" } });
  const pb = await db.patient.create({ data: { id: "pb_analytics", organizationId: ORG_B, name: "Analytics patient B", contexts: "" } });

  await makeRx("rx_a_pass", pa.id, "pass", daysAgo(1));
  await makeRx("rx_a_interaction", pa.id, "interaction", daysAgo(2));
  await makeRx("rx_a_old", pa.id, "pass", daysAgo(40));
  await makeRx("rx_b_pass", pb.id, "pass", daysAgo(1));
  RX_APPROVAL.rxA = pa.id;

  // Queue items for A: two pending (one assigned, one escalated), one confirmed
  // in window (retaining a resolved escalation flag to prove open-only
  // counting), one rejected in window, one confirmed outside the window.
  await db.confirmQueueItem.create({
    data: { prescriptionId: "rx_a_pass", fieldIndex: 1, state: "pending", assignedToId: "u_analytics_a", createdAt: daysAgo(1), updatedAt: daysAgo(1) },
  });
  await db.confirmQueueItem.create({
    data: { prescriptionId: "rx_a_interaction", fieldIndex: 1, state: "pending", createdAt: daysAgo(1), updatedAt: daysAgo(1), escalatedAt: daysAgo(1), escalatedById: "u_analytics_a", escalationReason: "Needs senior review" },
  });
  await db.confirmQueueItem.create({
    data: { prescriptionId: "rx_a_pass", fieldIndex: 2, state: "confirmed", createdAt: daysAgo(2), updatedAt: daysAgo(1), escalatedAt: daysAgo(1), escalatedById: "u_analytics_a", escalationReason: "Resolved flag must not count" },
  });
  await db.confirmQueueItem.create({
    data: { prescriptionId: "rx_a_interaction", fieldIndex: 2, state: "rejected", createdAt: daysAgo(3), updatedAt: daysAgo(1) },
  });
  await db.confirmQueueItem.create({
    data: { prescriptionId: "rx_a_old", fieldIndex: 1, state: "confirmed", createdAt: daysAgo(40), updatedAt: daysAgo(39) },
  });
  // Resolution transitions (in window): 1 day and 2 days of turnaround.
  await db.queueTransition.create({
    data: { prescriptionId: "rx_a_pass", fieldIndex: 2, fromState: "pending", toState: "confirmed", actorId: "u_analytics_a", createdAt: daysAgo(1) },
  });
  await db.queueTransition.create({
    data: { prescriptionId: "rx_a_interaction", fieldIndex: 2, fromState: "pending", toState: "rejected", actorId: "u_analytics_a", createdAt: daysAgo(1) },
  });
  await db.queueTransition.create({
    data: { prescriptionId: "rx_a_old", fieldIndex: 1, fromState: "pending", toState: "confirmed", actorId: "u_analytics_a", createdAt: daysAgo(39) },
  });

  // Clinic B: pending escalated queue item + prescription so isolation is testable.
  await db.confirmQueueItem.create({
    data: { prescriptionId: "rx_b_pass", fieldIndex: 1, state: "pending", createdAt: daysAgo(1), updatedAt: daysAgo(1), escalatedAt: daysAgo(1), escalationReason: "B escalated" },
  });

  // Plans, medications and doses.
  const planA = await db.therapyPlan.create({ data: { id: "plan_a_active", patientId: pa.id, status: "active", label: "A active" } });
  await db.therapyPlan.create({ data: { patientId: pa.id, status: "completed", label: "A completed" } });
  const medA = await db.medication.create({
    data: { id: "med_a", planId: planA.id, brand: "Dolo 650", molecule: "paracetamol", doseMg: 650, frequencyCode: "TDS", timesJson: "[]", durationDays: 5 },
  });
  await db.dose.createMany({
    data: [
      { medicationId: medA.id, scheduledAt: daysAgo(1), status: "taken" },
      { medicationId: medA.id, scheduledAt: daysAgo(1), status: "pending" },
      { medicationId: medA.id, scheduledAt: daysAgo(40), status: "missed" },
    ],
  });
  const planB = await db.therapyPlan.create({ data: { patientId: pb.id, status: "active", label: "B active" } });
  const medB = await db.medication.create({
    data: { planId: planB.id, brand: "Dolo 650", molecule: "paracetamol", doseMg: 650, frequencyCode: "OD", timesJson: "[]", durationDays: 5 },
  });
  await db.dose.create({ data: { medicationId: medB.id, scheduledAt: daysAgo(1), status: "taken" } });

  // Follow-ups (P5-20) counted in organisation analytics: A has three open
  // (one overdue, one due in the future, one without a due date), one done in
  // window and one cancelled outside it; B has one overdue open item.
  await db.followUp.createMany({
    data: [
      { organizationId: ORG_A, patientId: pa.id, reason: "overdue open", status: "open", dueAt: daysAgo(1), createdAt: daysAgo(5) },
      { organizationId: ORG_A, patientId: pa.id, reason: "future open", status: "open", dueAt: new Date(NOW.getTime() + 3 * DAY), createdAt: daysAgo(2) },
      { organizationId: ORG_A, patientId: pa.id, reason: "no due open", status: "open", dueAt: null, createdAt: daysAgo(1) },
      { organizationId: ORG_A, patientId: pa.id, reason: "done in window", status: "done", dueAt: daysAgo(3), createdAt: daysAgo(6), completedAt: daysAgo(2) },
      { organizationId: ORG_A, patientId: pa.id, reason: "cancelled out of window", status: "cancelled", createdAt: daysAgo(45), completedAt: daysAgo(40) },
      { organizationId: ORG_B, patientId: pb.id, reason: "B overdue", status: "open", dueAt: daysAgo(1), createdAt: daysAgo(2) },
    ],
  });

  // Reported medicines (P5-27) counted in organisation analytics: A has two
  // active (one added in window, one older), one removed in window; B has one
  // active added in window.
  await db.reportedMedication.createMany({
    data: [
      { organizationId: ORG_A, patientId: pa.id, name: "Glycomet 500", createdAt: daysAgo(1) },
      { organizationId: ORG_A, patientId: pa.id, name: "Telma 40", createdAt: daysAgo(40) },
      { organizationId: ORG_A, patientId: pa.id, name: "Vitamin C", createdAt: daysAgo(5), removedAt: daysAgo(2) },
      { organizationId: ORG_B, patientId: pb.id, name: "B reported med", createdAt: daysAgo(1) },
    ],
  });

  // Alerts: two in window (one unacknowledged), one outside.
  await db.escalationEvent.createMany({
    data: [
      { patientId: pa.id, kind: "manual", message: "x", acknowledged: false, createdAt: daysAgo(1) },
      { patientId: pa.id, kind: "manual", message: "x", acknowledged: true, createdAt: daysAgo(2) },
      { patientId: pa.id, kind: "manual", message: "x", acknowledged: false, createdAt: daysAgo(40) },
      { patientId: pb.id, kind: "manual", message: "x", acknowledged: false, createdAt: daysAgo(1) },
    ],
  });
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("pure helpers", () => {
  test("normalizeWindowDays defaults and clamps", () => {
    expect(normalizeWindowDays(undefined)).toBe(30);
    expect(normalizeWindowDays("abc")).toBe(30);
    expect(normalizeWindowDays(0)).toBe(30);
    expect(normalizeWindowDays(-5)).toBe(30);
    expect(normalizeWindowDays(1.5)).toBe(30);
    expect(normalizeWindowDays(Number.NaN)).toBe(30);
    expect(normalizeWindowDays(7)).toBe(7);
    expect(normalizeWindowDays(365)).toBe(365);
    expect(normalizeWindowDays(9999)).toBe(365);
  });

  test("turnaroundStats: empty → nulls; median/mean/p90 on valid samples", () => {
    expect(turnaroundStats([])).toEqual({ samples: 0, medianMs: null, meanMs: null, p90Ms: null });
    expect(turnaroundStats([-5])).toEqual({ samples: 0, medianMs: null, meanMs: null, p90Ms: null });
    expect(turnaroundStats([10, 20, 30])).toEqual({ samples: 3, medianMs: 20, meanMs: 20, p90Ms: 30 });
    // even count: median of the middle pair; p90 index = ceil(0.9*4)-1 = 3
    expect(turnaroundStats([5, 15, 25, 35])).toEqual({ samples: 4, medianMs: 20, meanMs: 20, p90Ms: 35 });
    expect(turnaroundStats([100, -1, 50])).toEqual({ samples: 2, medianMs: 75, meanMs: 75, p90Ms: 100 });
  });
});

describe("CSV export", () => {
  const sample: import("@/lib/org-analytics").OrgAnalytics = {
    organizationId: "org_csv",
    generatedAt: "2026-12-29T00:00:00.000Z",
    windowDays: 30,
    since: "2026-11-29T00:00:00.000Z",
    review: {
      open: 2,
      assignedOpen: 1,
      escalatedOpen: 1,
      resolvedInWindow: 2,
      confirmedInWindow: 1,
      rejectedInWindow: 1,
      turnaround: { samples: 2, medianMs: 1000, meanMs: 1500, p90Ms: 2000 },
    },
    prescriptions: {
      totalInWindow: 2,
      byVerdict: [
        { verdict: "interaction", count: 1 },
        { verdict: "pass", count: 1 },
      ],
    },
    followUp: {
      activePlans: 1,
      alertsInWindow: 2,
      alertsUnacknowledgedInWindow: 1,
      dosesScheduledInWindow: [
        { status: "pending", count: 1 },
        { status: "taken", count: 1 },
      ],
    },
    followUps: { open: 3, overdueOpen: 1, doneInWindow: 2, cancelledInWindow: 1 },
    reconciliation: { reportedActive: 4, reportedAddedInWindow: 2, reportedRemovedInWindow: 1 },
  };

  test("serialises the aggregate report as stable CRLF rows", () => {
    const csv = orgAnalyticsCsv(sample);
    expect(csv.startsWith("section,metric,key,value\r\n")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
    expect(csv).toContain("review,escalatedOpen,,1\r\n");
    expect(csv).toContain("review,turnaroundMedianMs,,1000\r\n");
    expect(csv).toContain("prescriptions,byVerdict,interaction,1\r\n");
    expect(csv).toContain("followUp,dosesScheduledInWindow,taken,1\r\n");
    expect(csv).toContain("followUps,overdueOpen,,1\r\n");
    expect(csv).toContain("followUps,doneInWindow,,2\r\n");
    expect(csv).toContain("reconciliation,reportedActive,,4\r\n");
    expect(csv).toContain("reconciliation,reportedRemovedInWindow,,1\r\n");
    expect(csv).not.toContain("patient");
  });

  test("neutralises spreadsheet formulas and quotes comma-containing text", () => {
    const hostile: import("@/lib/org-analytics").OrgAnalytics = {
      ...sample,
      organizationId: "=org",
      review: {
        ...sample.review,
        turnaround: { samples: 0, medianMs: null, meanMs: null, p90Ms: null },
      },
      prescriptions: {
        totalInWindow: 1,
        byVerdict: [{ verdict: "=SUM(A1)", count: 1 }],
      },
      followUp: {
        ...sample.followUp,
        dosesScheduledInWindow: [{ status: "taken,late", count: 1 }],
      },
    };
    const csv = orgAnalyticsCsv(hostile);
    expect(csv).toContain("meta,organizationId,,'=org\r\n");
    expect(csv).toContain("review,turnaroundMedianMs,,\r\n");
    expect(csv).toContain("prescriptions,byVerdict,'=SUM(A1),1\r\n");
    expect(csv).toContain('followUp,dosesScheduledInWindow,"taken,late",1\r\n');
  });

  test("serialises reviewer workload rows and neutralises formula-like reviewer identifiers", () => {
    const workload: import("@/lib/org-analytics").ReviewerWorkload = {
      organizationId: "org_csv",
      generatedAt: "2026-12-29T00:00:00.000Z",
      windowDays: 30,
      since: "2026-11-29T00:00:00.000Z",
      unassignedOpen: 2,
      reviewers: [
        {
          id: "u1",
          email: "clinician@example.invalid",
          role: "clinician",
          disabled: false,
          assignedOpen: 1,
          resolvedInWindow: 2,
          turnaround: { samples: 2, medianMs: 1000, meanMs: 1500, p90Ms: 2000 },
        },
      ],
    };
    const csv = reviewerWorkloadCsv(workload);
    expect(csv.startsWith("section,metric,key,value\r\n")).toBe(true);
    expect(csv).toContain("meta,unassignedOpen,,2\r\n");
    expect(csv).toContain("reviewer,assignedOpen,clinician@example.invalid,1\r\n");
    expect(csv).toContain("reviewer,turnaroundMedianMs,clinician@example.invalid,1000\r\n");
    const hostile = reviewerWorkloadCsv({
      ...workload,
      reviewers: [{ ...workload.reviewers[0]!, email: "=reviewer@example.invalid", role: "+clinician" }],
    });
    expect(hostile).toContain("reviewer,assignedOpen,'=reviewer@example.invalid,1\r\n");
    expect(hostile).toContain("reviewer,role,'=reviewer@example.invalid,'+clinician\r\n");
  });
});

describe("organisation analytics", () => {
  test("clinic A's report counts only its own rows, in the 30-day window", async () => {
    const r = await getOrgAnalytics(ORG_A, { now: NOW });
    expect(r.organizationId).toBe(ORG_A);
    expect(r.windowDays).toBe(30);
    expect(r.generatedAt).toBe(NOW.toISOString());
    expect(r.since).toBe(daysAgo(30).toISOString());
    expect(r.review).toEqual({
      open: 2,
      assignedOpen: 1,
      escalatedOpen: 1,
      resolvedInWindow: 2,
      confirmedInWindow: 1,
      rejectedInWindow: 1,
      // 1 day and 2 days → median/mean 1.5 days, p90 = the 2-day sample.
      turnaround: { samples: 2, medianMs: 1.5 * DAY, meanMs: 1.5 * DAY, p90Ms: 2 * DAY },
    });
    // pass + interaction in window; the 40-day-old pass is out of window.
    expect(r.prescriptions).toEqual({
      totalInWindow: 2,
      byVerdict: [
        { verdict: "interaction", count: 1 },
        { verdict: "pass", count: 1 },
      ],
    });
    expect(r.followUp).toEqual({
      activePlans: 1,
      alertsInWindow: 2,
      alertsUnacknowledgedInWindow: 1,
      dosesScheduledInWindow: [
        { status: "pending", count: 1 },
        { status: "taken", count: 1 },
      ],
    });
    // Clinic B's pending item, plan, alert and dose are not in A's numbers.
    expect(r.followUps).toEqual({ open: 3, overdueOpen: 1, doneInWindow: 1, cancelledInWindow: 0 });
    expect(r.reconciliation).toEqual({ reportedActive: 2, reportedAddedInWindow: 2, reportedRemovedInWindow: 1 });
    // Clinic B's pending item, plan, alert and dose are not in A's numbers.
    expect(JSON.stringify(r)).not.toContain(ORG_B);
  });

  test("clinic B sees only its own pending item and its own data", async () => {
    const r = await getOrgAnalytics(ORG_B, { now: NOW });
    expect(r.organizationId).toBe(ORG_B);
    expect(r.review.open).toBe(1);
    expect(r.review.assignedOpen).toBe(0);
    expect(r.review.escalatedOpen).toBe(1);
    expect(r.review.resolvedInWindow).toBe(0);
    expect(r.review.turnaround.samples).toBe(0);
    expect(r.prescriptions.totalInWindow).toBe(1);
    expect(r.followUp.activePlans).toBe(1);
    expect(r.followUp.alertsInWindow).toBe(1);
    expect(r.followUp.dosesScheduledInWindow).toEqual([{ status: "taken", count: 1 }]);
    expect(r.followUps).toEqual({ open: 1, overdueOpen: 1, doneInWindow: 0, cancelledInWindow: 0 });
    expect(r.reconciliation).toEqual({ reportedActive: 1, reportedAddedInWindow: 1, reportedRemovedInWindow: 0 });
  });

  test("escalatedOpen counts only pending escalated rows in the caller's organisation", async () => {
    const flaggedA = await db.confirmQueueItem.count({
      where: { prescription: { patient: { organizationId: ORG_A } }, escalatedAt: { not: null } },
    });
    expect(flaggedA).toBe(2); // one pending + one resolved with a retained flag
    const a = await getOrgAnalytics(ORG_A, { now: NOW });
    expect(a.review.escalatedOpen).toBe(1);
    const b = await getOrgAnalytics(ORG_B, { now: NOW });
    expect(b.review.escalatedOpen).toBe(1);
  });

  test("window filtering: days=1 keeps only the 1-day boundary rows", async () => {
    const r = await getOrgAnalytics(ORG_A, { now: NOW, days: 1 });
    expect(r.windowDays).toBe(1);
    // Prescriptions created daysAgo(1) is at the boundary (gte) → included;
    // daysAgo(2) is excluded.
    expect(r.prescriptions.totalInWindow).toBe(1);
    expect(r.prescriptions.byVerdict).toEqual([{ verdict: "pass", count: 1 }]);
    // Items resolved with updatedAt daysAgo(1) remain in window (2); the
    // 40-day-old one is still excluded.
    expect(r.review.resolvedInWindow).toBe(2);
    // Alerts in window: only the 1-day-old unacknowledged one (2 days excluded).
    expect(r.followUp.alertsInWindow).toBe(1);
    // Doses: only the two scheduled at daysAgo(1).
    expect(r.followUp.dosesScheduledInWindow).toEqual([
      { status: "pending", count: 1 },
      { status: "taken", count: 1 },
    ]);
  });

  test("an organisation with no data gets zeros and null turnaround", async () => {
    const r = await getOrgAnalytics(ORG_EMPTY, { now: NOW });
    expect(r.review).toEqual({
      open: 0,
      assignedOpen: 0,
      escalatedOpen: 0,
      resolvedInWindow: 0,
      confirmedInWindow: 0,
      rejectedInWindow: 0,
      turnaround: { samples: 0, medianMs: null, meanMs: null, p90Ms: null },
    });
    expect(r.prescriptions).toEqual({ totalInWindow: 0, byVerdict: [] });
    expect(r.followUp).toEqual({
      activePlans: 0,
      alertsInWindow: 0,
      alertsUnacknowledgedInWindow: 0,
      dosesScheduledInWindow: [],
    });
    expect(r.followUps).toEqual({ open: 0, overdueOpen: 0, doneInWindow: 0, cancelledInWindow: 0 });
    expect(r.reconciliation).toEqual({ reportedActive: 0, reportedAddedInWindow: 0, reportedRemovedInWindow: 0 });
  });
});

describe("reviewer workload", () => {
  test("returns clinical reviewers with assigned-open and resolved-in-window counts, org-scoped", async () => {
    const a = await getReviewerWorkload(ORG_A, { now: NOW });
    expect(a.organizationId).toBe(ORG_A);
    expect(a.windowDays).toBe(30);
    expect(a.unassignedOpen).toBe(1);
    expect(a.reviewers).toEqual([
      {
        id: "u_analytics_a",
        email: "analytics.a@example.invalid",
        role: "clinician",
        disabled: false,
        assignedOpen: 1,
        resolvedInWindow: 2,
        turnaround: { samples: 2, medianMs: 1.5 * DAY, meanMs: 1.5 * DAY, p90Ms: 2 * DAY },
      },
      {
        id: "u_analytics_disabled",
        email: "analytics.disabled@example.invalid",
        role: "clinician",
        disabled: true,
        assignedOpen: 0,
        resolvedInWindow: 0,
        turnaround: { samples: 0, medianMs: null, meanMs: null, p90Ms: null },
      },
    ]);

    const b = await getReviewerWorkload(ORG_B, { now: NOW });
    expect(b.unassignedOpen).toBe(1);
    expect(b.reviewers).toEqual([
      {
        id: "u_analytics_b",
        email: "analytics.b@example.invalid",
        role: "clinician",
        disabled: false,
        assignedOpen: 0,
        resolvedInWindow: 0,
        turnaround: { samples: 0, medianMs: null, meanMs: null, p90Ms: null },
      },
    ]);
  });

  test("computes per-reviewer turnaround only from in-window resolved transitions", async () => {
    const a = await getReviewerWorkload(ORG_A, { now: NOW });
    const active = a.reviewers.find((reviewer) => reviewer.id === "u_analytics_a");
    expect(active?.turnaround).toEqual({ samples: 2, medianMs: 1.5 * DAY, meanMs: 1.5 * DAY, p90Ms: 2 * DAY });
    const oneDay = await getReviewerWorkload(ORG_A, { now: NOW, days: 1 });
    expect(oneDay.reviewers[0]?.turnaround.samples).toBe(2);
  });

  test("respects the window and returns an empty list for an empty organisation", async () => {
    const oneDay = await getReviewerWorkload(ORG_A, { now: NOW, days: 1 });
    expect(oneDay.windowDays).toBe(1);
    expect(oneDay.reviewers[0]?.resolvedInWindow).toBe(2);
    const empty = await getReviewerWorkload(ORG_EMPTY, { now: NOW });
    expect(empty.unassignedOpen).toBe(0);
    expect(empty.reviewers).toEqual([]);
  });
});

describe("route wiring", () => {
  test("GET /api/analytics/org answers 200 with the envelope; bad days falls back to 30", async () => {
    const { GET } = await import("@/app/api/analytics/org/route");
    const res = await GET(new Request("http://localhost/api/analytics/org?days=abc") as never);
    const body = (await res.json()) as { ok: boolean; data?: { analytics: { organizationId: string; windowDays: number } } };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    // Bun test has no Next request scope → the gate resolves the anonymous
    // demo principal (org_demo), as in the other route suites.
    expect(body.data!.analytics.organizationId).toBe("org_demo");
    expect(body.data!.analytics.windowDays).toBe(30);
  });

  test("GET /api/analytics/org?days=9999 clamps to 365", async () => {
    const { GET } = await import("@/app/api/analytics/org/route");
    const res = await GET(new Request("http://localhost/api/analytics/org?days=9999") as never);
    const body = (await res.json()) as { ok: boolean; data?: { analytics: { windowDays: number } } };
    expect(res.status).toBe(200);
    expect(body.data!.analytics.windowDays).toBe(365);
  });

  test("GET /api/analytics/org/export returns an aggregate CSV attachment", async () => {
    const { GET } = await import("@/app/api/analytics/org/export/route");
    const res = await GET(new Request("http://localhost/api/analytics/org/export?days=abc") as never);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="org-analytics-org_demo.csv"');
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const body = await res.text();
    expect(body.startsWith("section,metric,key,value\r\n")).toBe(true);
    expect(body).toContain("meta,windowDays,,30\r\n");
    const clamped = await GET(new Request("http://localhost/api/analytics/org/export?days=9999") as never);
    expect(await clamped.text()).toContain("meta,windowDays,,365\r\n");
    const auditRows = await db.auditLog.findMany({
      where: { action: "analytics.org_exported", organizationId: "org_demo" },
    });
    expect(auditRows.length).toBe(2);
    expect(auditRows.every((row) => row.actorId === null)).toBe(true);
    expect(
      auditRows.map((row) => (JSON.parse(row.metaJson) as { windowDays: number }).windowDays).sort((a, b) => a - b),
    ).toEqual([30, 365]);
  });

  test("GET /api/analytics/reviewers returns the admin workload envelope", async () => {
    const { GET } = await import("@/app/api/analytics/reviewers/route");
    const res = await GET(new Request("http://localhost/api/analytics/reviewers?days=abc") as never);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data?: { workload: { organizationId: string; windowDays: number; unassignedOpen: number; reviewers: unknown[] } };
    };
    expect(body.ok).toBe(true);
    expect(body.data!.workload.organizationId).toBe("org_demo");
    expect(body.data!.workload.windowDays).toBe(30);
    expect(body.data!.workload.unassignedOpen).toBe(0);
    expect(body.data!.workload.reviewers).toEqual([]);
  });

  test("GET /api/analytics/reviewers/export returns a reviewer-workload CSV with audit", async () => {
    const { GET } = await import("@/app/api/analytics/reviewers/export/route");
    const res = await GET(new Request("http://localhost/api/analytics/reviewers/export?days=abc") as never);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="reviewer-workload-org_demo.csv"',
    );
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const body = await res.text();
    expect(body.startsWith("section,metric,key,value\r\n")).toBe(true);
    expect(body).toContain("meta,windowDays,,30\r\n");
    const auditRows = await db.auditLog.findMany({
      where: { action: "analytics.reviewer_workload_exported", organizationId: "org_demo" },
    });
    expect(auditRows.length).toBe(1);
    expect(auditRows[0]!.actorId).toBeNull();
    expect(JSON.parse(auditRows[0]!.metaJson)).toEqual({ windowDays: 30, format: "csv" });
  });
});
