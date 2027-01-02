/**
 * Organisation-level operational analytics (Phase Five F — tracker P5-3).
 *
 * A clinic's B2B report, not a patient's adherence view (that stays in
 * /api/analytics via computeAnalytics). Every query is scoped to ONE
 * organisation: prescriptions/queue items reach the org through the patient
 * relation; plans, doses and escalation events likewise. A second clinic's
 * rows can never enter a count.
 *
 * WINDOW: all figures except "open" queue items, active plans and the
 * unacknowledged alert count are restricted to the last N days (default 30,
 * clamped 1..365; non-numeric input falls back to the default). Dates are
 * UTC instants.
 *
 * TURNAROUND: measured as QueueTransition.createdAt − ConfirmQueueItem.createdAt
 * for resolved items (confirmed/rejected) whose resolution transition falls in
 * the window. The confirmation queue's own updatedAt is NOT used: assignment
 * also writes the row, so updatedAt is not reliably the resolution time.
 * Samples without a matching resolution transition are skipped (never invented).
 */
import { db } from "@/lib/db";
import { roleAllows } from "@/lib/auth-gate";
import { isRole } from "@/lib/roles";

export const DEFAULT_WINDOW_DAYS = 30;
export const MAX_WINDOW_DAYS = 365;

export interface TurnaroundStats {
  samples: number;
  medianMs: number | null;
  meanMs: number | null;
  p90Ms: number | null;
}

export interface OrgAnalytics {
  organizationId: string;
  generatedAt: string;
  windowDays: number;
  since: string;
  review: {
    open: number;
    assignedOpen: number;
    escalatedOpen: number;
    resolvedInWindow: number;
    confirmedInWindow: number;
    rejectedInWindow: number;
    turnaround: TurnaroundStats;
  };
  prescriptions: {
    totalInWindow: number;
    byVerdict: { verdict: string; count: number }[];
  };
  followUp: {
    activePlans: number;
    alertsInWindow: number;
    alertsUnacknowledgedInWindow: number;
    dosesScheduledInWindow: { status: string; count: number }[];
  };
  followUps: {
    open: number;
    overdueOpen: number;
    doneInWindow: number;
    cancelledInWindow: number;
  };
  reconciliation: {
    reportedActive: number;
    reportedAddedInWindow: number;
    reportedRemovedInWindow: number;
  };
}

export interface ReviewerWorkloadRow {
  id: string;
  email: string;
  role: string;
  disabled: boolean;
  assignedOpen: number;
  resolvedInWindow: number;
  turnaround: TurnaroundStats;
}

export interface ReviewerWorkload {
  organizationId: string;
  generatedAt: string;
  windowDays: number;
  since: string;
  unassignedOpen: number;
  reviewers: ReviewerWorkloadRow[];
}

/** Clamp/normalise a `days` query value. Non-integer or non-positive → default. */
export function normalizeWindowDays(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || !Number.isInteger(raw) || raw < 1) {
    return DEFAULT_WINDOW_DAYS;
  }
  return Math.min(MAX_WINDOW_DAYS, raw);
}

export function turnaroundStats(durationsMs: number[]): TurnaroundStats {
  const valid = durationsMs.filter((d) => Number.isFinite(d) && d >= 0).sort((a, b) => a - b);
  if (valid.length === 0) return { samples: 0, medianMs: null, meanMs: null, p90Ms: null };
  const n = valid.length;
  const mid = Math.floor(n / 2);
  const median = n % 2 === 1 ? valid[mid] : Math.round((valid[mid - 1] + valid[mid]) / 2);
  const mean = Math.round(valid.reduce((a, b) => a + b, 0) / n);
  const p90Index = Math.min(n - 1, Math.ceil(0.9 * n) - 1);
  return { samples: n, medianMs: median, meanMs: mean, p90Ms: valid[p90Index] };
}

export async function getOrgAnalytics(
  organizationId: string,
  options: { days?: unknown; now?: Date } = {},
): Promise<OrgAnalytics> {
  if (!organizationId) throw new Error("organizationId is required");
  const windowDays = normalizeWindowDays(options.days);
  const now = options.now ?? new Date();
  const since = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);
  const orgFilter = { patient: { organizationId } };

  const [
    open,
    assignedOpen,
    escalatedOpen,
    resolvedItems,
    prescriptionGroups,
    activePlans,
    alertsInWindow,
    alertsUnacknowledgedInWindow,
    doseGroups,
    followUpsOpen,
    followUpsOverdue,
    followUpsDoneInWindow,
    followUpsCancelledInWindow,
    reconciliationActive,
    reconciliationAdded,
    reconciliationRemoved,
  ] = await Promise.all([
    db.confirmQueueItem.count({ where: { state: "pending", prescription: orgFilter } }),
    db.confirmQueueItem.count({
      where: { state: "pending", assignedToId: { not: null }, prescription: orgFilter },
    }),
    db.confirmQueueItem.count({
      where: { state: "pending", escalatedAt: { not: null }, prescription: orgFilter },
    }),
    db.confirmQueueItem.findMany({
      where: { state: { in: ["confirmed", "rejected"] }, updatedAt: { gte: since }, prescription: orgFilter },
      select: { prescriptionId: true, fieldIndex: true, state: true, createdAt: true, updatedAt: true },
    }),
    db.prescription.groupBy({
      by: ["verdict"],
      where: { createdAt: { gte: since }, ...orgFilter },
      _count: { _all: true },
    }),
    db.therapyPlan.count({ where: { status: "active", ...orgFilter } }),
    db.escalationEvent.count({ where: { createdAt: { gte: since }, ...orgFilter } }),
    db.escalationEvent.count({ where: { createdAt: { gte: since }, acknowledged: false, ...orgFilter } }),
    db.dose.groupBy({
      by: ["status"],
      where: { scheduledAt: { gte: since, lte: now }, medication: { plan: orgFilter } },
      _count: { _all: true },
    }),
    db.followUp.count({ where: { organizationId, status: "open" } }),
    db.followUp.count({
      where: { organizationId, status: "open", dueAt: { not: null, lt: now } },
    }),
    db.followUp.count({
      where: { organizationId, status: "done", completedAt: { gte: since } },
    }),
    db.followUp.count({
      where: { organizationId, status: "cancelled", completedAt: { gte: since } },
    }),
    db.reportedMedication.count({ where: { organizationId, removedAt: null } }),
    db.reportedMedication.count({ where: { organizationId, createdAt: { gte: since } } }),
    db.reportedMedication.count({ where: { organizationId, removedAt: { gte: since } } }),
  ]);

  const resolvedInWindow = resolvedItems.length;
  const confirmedInWindow = resolvedItems.filter((i) => i.state === "confirmed").length;
  const rejectedInWindow = resolvedItems.filter((i) => i.state === "rejected").length;

  // Resolution timestamps: the append-only transition rows, filtered to this
  // organisation's resolved items (bounded by the window) and matched on
  // (prescriptionId, fieldIndex).
  const prescriptionIds = [...new Set(resolvedItems.map((i) => i.prescriptionId))];
  const transitions = prescriptionIds.length
    ? await db.queueTransition.findMany({
        where: {
          prescriptionId: { in: prescriptionIds },
          toState: { in: ["confirmed", "rejected"] },
          createdAt: { gte: since },
        },
        select: { prescriptionId: true, fieldIndex: true, toState: true, createdAt: true },
      })
    : [];
  const transitionByKey = new Map<string, Date>();
  for (const t of transitions) {
    const key = `${t.prescriptionId}:${t.fieldIndex}`;
    if (!transitionByKey.has(key)) transitionByKey.set(key, t.createdAt);
  }
  const durations: number[] = [];
  for (const item of resolvedItems) {
    const resolvedAt = transitionByKey.get(`${item.prescriptionId}:${item.fieldIndex}`);
    if (!resolvedAt) continue;
    const ms = resolvedAt.getTime() - item.createdAt.getTime();
    if (ms >= 0) durations.push(ms);
  }

  return {
    organizationId,
    generatedAt: now.toISOString(),
    windowDays,
    since: since.toISOString(),
    review: {
      open,
      assignedOpen,
      escalatedOpen,
      resolvedInWindow,
      confirmedInWindow,
      rejectedInWindow,
      turnaround: turnaroundStats(durations),
    },
    prescriptions: {
      totalInWindow: prescriptionGroups.reduce((acc, g) => acc + g._count._all, 0),
      byVerdict: prescriptionGroups
        .map((g) => ({ verdict: g.verdict, count: g._count._all }))
        .sort((a, b) => a.verdict.localeCompare(b.verdict)),
    },
    followUp: {
      activePlans,
      alertsInWindow,
      alertsUnacknowledgedInWindow,
      dosesScheduledInWindow: doseGroups
        .map((g) => ({ status: g.status, count: g._count._all }))
        .sort((a, b) => a.status.localeCompare(b.status)),
    },
    followUps: {
      open: followUpsOpen,
      overdueOpen: followUpsOverdue,
      doneInWindow: followUpsDoneInWindow,
      cancelledInWindow: followUpsCancelledInWindow,
    },
    reconciliation: {
      reportedActive: reconciliationActive,
      reportedAddedInWindow: reconciliationAdded,
      reportedRemovedInWindow: reconciliationRemoved,
    },
  };
}

type CsvValue = string | number | null;

/** RFC-4180 cell quoting plus spreadsheet-formula neutralisation for text. */
function csvCell(value: CsvValue): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const guarded = /^\s*[=+\-@]|^[\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

/**
 * Serialise the aggregate organisation report as a stable four-column CSV
 * (section, metric, key, value). The source object contains only aggregate
 * counts and timestamps — no patient, staff or free-text review data. Text
 * cells are quoted per RFC 4180 and formula-like prefixes are neutralised so
 * opening the report in a spreadsheet cannot turn a label into a formula.
 */
export function orgAnalyticsCsv(analytics: OrgAnalytics): string {
  const rows: CsvValue[][] = [
    ["section", "metric", "key", "value"],
    ["meta", "organizationId", "", analytics.organizationId],
    ["meta", "generatedAt", "", analytics.generatedAt],
    ["meta", "windowDays", "", analytics.windowDays],
    ["meta", "since", "", analytics.since],
    ["review", "open", "", analytics.review.open],
    ["review", "assignedOpen", "", analytics.review.assignedOpen],
    ["review", "escalatedOpen", "", analytics.review.escalatedOpen],
    ["review", "resolvedInWindow", "", analytics.review.resolvedInWindow],
    ["review", "confirmedInWindow", "", analytics.review.confirmedInWindow],
    ["review", "rejectedInWindow", "", analytics.review.rejectedInWindow],
    ["review", "turnaroundSamples", "", analytics.review.turnaround.samples],
    ["review", "turnaroundMedianMs", "", analytics.review.turnaround.medianMs],
    ["review", "turnaroundMeanMs", "", analytics.review.turnaround.meanMs],
    ["review", "turnaroundP90Ms", "", analytics.review.turnaround.p90Ms],
    ["prescriptions", "totalInWindow", "", analytics.prescriptions.totalInWindow],
  ];
  for (const row of analytics.prescriptions.byVerdict) {
    rows.push(["prescriptions", "byVerdict", row.verdict, row.count]);
  }
  rows.push(
    ["followUp", "activePlans", "", analytics.followUp.activePlans],
    ["followUp", "alertsInWindow", "", analytics.followUp.alertsInWindow],
    ["followUp", "alertsUnacknowledgedInWindow", "", analytics.followUp.alertsUnacknowledgedInWindow],
  );
  for (const row of analytics.followUp.dosesScheduledInWindow) {
    rows.push(["followUp", "dosesScheduledInWindow", row.status, row.count]);
  }
  rows.push(
    ["followUps", "open", "", analytics.followUps.open],
    ["followUps", "overdueOpen", "", analytics.followUps.overdueOpen],
    ["followUps", "doneInWindow", "", analytics.followUps.doneInWindow],
    ["followUps", "cancelledInWindow", "", analytics.followUps.cancelledInWindow],
  );
  rows.push(
    ["reconciliation", "reportedActive", "", analytics.reconciliation.reportedActive],
    ["reconciliation", "reportedAddedInWindow", "", analytics.reconciliation.reportedAddedInWindow],
    ["reconciliation", "reportedRemovedInWindow", "", analytics.reconciliation.reportedRemovedInWindow],
  );
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/**
 * Admin-only operational workload by clinical reviewer. Counts pending items
 * assigned to each clinical_write user and confirmed/rejected transitions those
 * users recorded in the window. The caller's admin route supplies the
 * organisation; no patient identifiers, review reasons or patient-level rows
 * are returned. Disabled reviewers remain listed with historical counts and a
 * `disabled` flag so an administrator can see both.
 */
export async function getReviewerWorkload(
  organizationId: string,
  options: { days?: unknown; now?: Date } = {},
): Promise<ReviewerWorkload> {
  if (!organizationId) throw new Error("organizationId is required");
  const windowDays = normalizeWindowDays(options.days);
  const now = options.now ?? new Date();
  const since = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);
  const orgFilter = { patient: { organizationId } };

  const [users, assignedGroups, unassignedOpen, resolvedItems] = await Promise.all([
    db.user.findMany({
      where: { organizationId },
      select: { id: true, email: true, role: true, disabledAt: true },
      orderBy: { email: "asc" },
    }),
    db.confirmQueueItem.groupBy({
      by: ["assignedToId"],
      where: { state: "pending", assignedToId: { not: null }, prescription: orgFilter },
      _count: { _all: true },
    }),
    db.confirmQueueItem.count({
      where: { state: "pending", assignedToId: null, prescription: orgFilter },
    }),
    db.confirmQueueItem.findMany({
      where: { state: { in: ["confirmed", "rejected"] }, updatedAt: { gte: since }, prescription: orgFilter },
      select: { prescriptionId: true, fieldIndex: true, createdAt: true },
    }),
  ]);

  const assignedByUser = new Map<string, number>();
  for (const group of assignedGroups) {
    if (group.assignedToId) assignedByUser.set(group.assignedToId, group._count._all);
  }

  const resolvedKeys = new Set<string>();
  const resolvedCreatedAt = new Map<string, Date>();
  for (const item of resolvedItems) {
    const key = `${item.prescriptionId}:${item.fieldIndex}`;
    resolvedKeys.add(key);
    resolvedCreatedAt.set(key, item.createdAt);
  }
  const resolvedByUser = new Map<string, number>();
  const durationsByUser = new Map<string, number[]>();
  if (resolvedKeys.size > 0) {
    const transitions = await db.queueTransition.findMany({
      where: {
        prescriptionId: { in: [...new Set(resolvedItems.map((item) => item.prescriptionId))] },
        toState: { in: ["confirmed", "rejected"] },
        createdAt: { gte: since },
        actorId: { not: null },
      },
      select: { prescriptionId: true, fieldIndex: true, actorId: true, createdAt: true },
    });
    for (const transition of transitions) {
      if (!transition.actorId) continue;
      const key = `${transition.prescriptionId}:${transition.fieldIndex}`;
      if (!resolvedKeys.has(key)) continue;
      resolvedByUser.set(transition.actorId, (resolvedByUser.get(transition.actorId) ?? 0) + 1);
      const startedAt = resolvedCreatedAt.get(key);
      if (startedAt) {
        const ms = transition.createdAt.getTime() - startedAt.getTime();
        if (ms >= 0) {
          const samples = durationsByUser.get(transition.actorId) ?? [];
          samples.push(ms);
          durationsByUser.set(transition.actorId, samples);
        }
      }
    }
  }

  const reviewers = users
    .filter((user) => roleAllows(isRole(user.role) ? user.role : "viewer", "clinical_write"))
    .map((user) => ({
      id: user.id,
      email: user.email,
      role: user.role,
      disabled: user.disabledAt !== null,
      assignedOpen: assignedByUser.get(user.id) ?? 0,
      resolvedInWindow: resolvedByUser.get(user.id) ?? 0,
      turnaround: turnaroundStats(durationsByUser.get(user.id) ?? []),
    }));

  return {
    organizationId,
    generatedAt: now.toISOString(),
    windowDays,
    since: since.toISOString(),
    unassignedOpen,
    reviewers,
  };
}

/**
 * Serialise the admin-only reviewer workload report as a stable four-column CSV
 * (section, metric, key, value). Reviewer email is the key for each reviewer
 * metric; the same RFC-4180 quoting and spreadsheet-formula neutralisation as
 * the organisation analytics CSV applies. No patient data is present.
 */
export function reviewerWorkloadCsv(workload: ReviewerWorkload): string {
  const rows: CsvValue[][] = [
    ["section", "metric", "key", "value"],
    ["meta", "organizationId", "", workload.organizationId],
    ["meta", "generatedAt", "", workload.generatedAt],
    ["meta", "windowDays", "", workload.windowDays],
    ["meta", "since", "", workload.since],
    ["meta", "unassignedOpen", "", workload.unassignedOpen],
  ];
  for (const reviewer of workload.reviewers) {
    rows.push(
      ["reviewer", "role", reviewer.email, reviewer.role],
      ["reviewer", "disabled", reviewer.email, reviewer.disabled ? "true" : "false"],
      ["reviewer", "assignedOpen", reviewer.email, reviewer.assignedOpen],
      ["reviewer", "resolvedInWindow", reviewer.email, reviewer.resolvedInWindow],
      ["reviewer", "turnaroundSamples", reviewer.email, reviewer.turnaround.samples],
      ["reviewer", "turnaroundMedianMs", reviewer.email, reviewer.turnaround.medianMs],
      ["reviewer", "turnaroundMeanMs", reviewer.email, reviewer.turnaround.meanMs],
      ["reviewer", "turnaroundP90Ms", reviewer.email, reviewer.turnaround.p90Ms],
    );
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export interface BranchAnalyticsRow {
  branchId: string;
  name: string;
  patients: number;
  openReviews: number;
  escalatedOpen: number;
  resolvedInWindow: number;
  turnaround: TurnaroundStats;
}

export interface BranchAnalyticsUnassigned {
  patients: number;
  openReviews: number;
  escalatedOpen: number;
  resolvedInWindow: number;
}

export interface BranchAnalytics {
  organizationId: string;
  generatedAt: string;
  windowDays: number;
  since: string;
  branches: BranchAnalyticsRow[];
  unassigned: BranchAnalyticsUnassigned;
}

/**
 * Per-branch operational counts (P5-12): the same aggregate language as
 * `getOrgAnalytics`, split by the branch a patient is assigned to
 * (`Patient.branchId`). Patients with no branch, or with a branch id outside
 * this organisation (a data anomaly) fall into the `unassigned` bucket rather
 * than being dropped. Branch rows are always listed (alphabetical) even with
 * zero counts. Aggregate counts only — no patient identifiers, no staff data.
 */
export async function getBranchAnalytics(
  organizationId: string,
  options: { days?: unknown; now?: Date } = {},
): Promise<BranchAnalytics> {
  if (!organizationId) throw new Error("organizationId is required");
  const windowDays = normalizeWindowDays(options.days);
  const now = options.now ?? new Date();
  const since = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);
  const orgFilter = { patient: { organizationId } };

  const [branchRows, patientGroups, pendingItems, resolvedItems] = await Promise.all([
    db.branch.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.patient.groupBy({
      by: ["branchId"],
      where: { organizationId },
      _count: { _all: true },
    }),
    db.confirmQueueItem.findMany({
      where: { state: "pending", prescription: orgFilter },
      select: {
        escalatedAt: true,
        prescription: { select: { patient: { select: { branchId: true } } } },
      },
    }),
    db.confirmQueueItem.findMany({
      where: {
        state: { in: ["confirmed", "rejected"] },
        updatedAt: { gte: since },
        prescription: orgFilter,
      },
      select: {
        prescriptionId: true,
        fieldIndex: true,
        createdAt: true,
        prescription: { select: { patient: { select: { branchId: true } } } },
      },
    }),
  ]);

  // Resolution timestamps come from the append-only transition rows, matched on
  // (prescriptionId, fieldIndex) — the same law as getOrgAnalytics. A resolved
  // row without a matching transition contributes no turnout sample.
  const prescriptionIds = [...new Set(resolvedItems.map((i) => i.prescriptionId))];
  const transitions = prescriptionIds.length
    ? await db.queueTransition.findMany({
        where: {
          prescriptionId: { in: prescriptionIds },
          toState: { in: ["confirmed", "rejected"] },
          createdAt: { gte: since },
        },
        select: { prescriptionId: true, fieldIndex: true, toState: true, createdAt: true },
      })
    : [];
  const transitionByKey = new Map<string, Date>();
  for (const t of transitions) {
    const key = `${t.prescriptionId}:${t.fieldIndex}`;
    if (!transitionByKey.has(key)) transitionByKey.set(key, t.createdAt);
  }

  const known = new Set(branchRows.map((b) => b.id));
  type Acc = {
    patients: number;
    openReviews: number;
    escalatedOpen: number;
    resolvedInWindow: number;
    durations: number[];
  };
  const blank = (): Acc => ({
    patients: 0,
    openReviews: 0,
    escalatedOpen: 0,
    resolvedInWindow: 0,
    durations: [],
  });
  const byBranch = new Map<string, Acc>();
  const unassigned = blank();
  const bucketFor = (branchId: string | null | undefined): Acc => {
    if (branchId && known.has(branchId)) {
      let acc = byBranch.get(branchId);
      if (!acc) {
        acc = blank();
        byBranch.set(branchId, acc);
      }
      return acc;
    }
    return unassigned;
  };

  for (const group of patientGroups) {
    bucketFor(group.branchId).patients += group._count._all;
  }
  for (const item of pendingItems) {
    const acc = bucketFor(item.prescription.patient?.branchId ?? null);
    acc.openReviews += 1;
    if (item.escalatedAt) acc.escalatedOpen += 1;
  }
  for (const item of resolvedItems) {
    const acc = bucketFor(item.prescription.patient?.branchId ?? null);
    acc.resolvedInWindow += 1;
    const resolvedAt = transitionByKey.get(`${item.prescriptionId}:${item.fieldIndex}`);
    if (resolvedAt) {
      const ms = resolvedAt.getTime() - item.createdAt.getTime();
      if (ms >= 0) acc.durations.push(ms);
    }
  }

  const branches: BranchAnalyticsRow[] = branchRows.map((branch) => {
    const acc = byBranch.get(branch.id) ?? blank();
    return {
      branchId: branch.id,
      name: branch.name,
      patients: acc.patients,
      openReviews: acc.openReviews,
      escalatedOpen: acc.escalatedOpen,
      resolvedInWindow: acc.resolvedInWindow,
      turnaround: turnaroundStats(acc.durations),
    };
  });

  return {
    organizationId,
    generatedAt: now.toISOString(),
    windowDays,
    since: since.toISOString(),
    branches,
    unassigned: {
      patients: unassigned.patients,
      openReviews: unassigned.openReviews,
      escalatedOpen: unassigned.escalatedOpen,
      resolvedInWindow: unassigned.resolvedInWindow,
    },
  };
}

/**
 * Serialise the per-branch report as the same stable four-column CSV
 * (section, metric, key, value) as `orgAnalyticsCsv`. Branch rows use the
 * branch id as `key` and carry the branch name as a `name` row; text cells are
 * RFC-4180 quoted and formula-prefixes neutralised. Aggregate counts only — no
 * patient identifiers.
 */
export function branchAnalyticsCsv(analytics: BranchAnalytics): string {
  const rows: CsvValue[][] = [
    ["section", "metric", "key", "value"],
    ["meta", "organizationId", "", analytics.organizationId],
    ["meta", "generatedAt", "", analytics.generatedAt],
    ["meta", "windowDays", "", analytics.windowDays],
    ["meta", "since", "", analytics.since],
  ];
  for (const branch of analytics.branches) {
    rows.push(
      ["branch", "name", branch.branchId, branch.name],
      ["branch", "patients", branch.branchId, branch.patients],
      ["branch", "openReviews", branch.branchId, branch.openReviews],
      ["branch", "escalatedOpen", branch.branchId, branch.escalatedOpen],
      ["branch", "resolvedInWindow", branch.branchId, branch.resolvedInWindow],
      ["branch", "turnaroundSamples", branch.branchId, branch.turnaround.samples],
      ["branch", "turnaroundMedianMs", branch.branchId, branch.turnaround.medianMs],
      ["branch", "turnaroundMeanMs", branch.branchId, branch.turnaround.meanMs],
      ["branch", "turnaroundP90Ms", branch.branchId, branch.turnaround.p90Ms],
    );
  }
  rows.push(
    ["unassigned", "patients", "", analytics.unassigned.patients],
    ["unassigned", "openReviews", "", analytics.unassigned.openReviews],
    ["unassigned", "escalatedOpen", "", analytics.unassigned.escalatedOpen],
    ["unassigned", "resolvedInWindow", "", analytics.unassigned.resolvedInWindow],
  );
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
