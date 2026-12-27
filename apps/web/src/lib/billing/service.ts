/**
 * Organisation-scoped billing foundations (Phase Nine, P9-2).
 *
 * WHAT THIS IS. Durable tables and functions for subscriptions, usage
 * measurement, invoice history and customer support records, all keyed by the
 * caller's organisation. It is the data foundation a B2B SaaS product needs —
 * not a billing system: there is no charging, no tax, no proration and no
 * payment gateway (see provider.ts).
 *
 * TENANT LAW. Every function takes an explicit `organizationId` and every query
 * includes it in its `where` clause. Nothing here reads an identity from a
 * caller-supplied object. The route that exposes the overview passes the
 * principal's organisation.
 *
 * NO INVENTED COMMERCIAL TERMS. There is no seeded plan, no default price and
 * no default limit. A plan is created only by an operator entering one; a plan
 * limit is honoured only when the plan is active and the subscription status is
 * `active` or `trialing`; an unreadable limit grants nothing.
 *
 * PRIVACY. Usage metrics are counters with a name and quantity — never patient
 * data. Support cases carry a short subject/category/priority and deliberately
 * have no patient link (documented in the schema).
 */
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getBillingProvider } from "./provider";
import {
  FEATURE_KEY_RE,
  isEntitledStatus,
  isSupportCategory,
  isSupportPriority,
  MAX_LIMIT_VALUE,
  parsePlanLimits,
  type BillingOverview,
  type Entitlement,
  type InvoiceSummary,
  type PlanSummary,
  type SubscriptionSummary,
  type SupportCaseSummary,
  type UsageSummary,
} from "./types";

const MAX_QUANTITY = 1_000_000;
const MAX_IDEMPOTENCY_KEY_LENGTH = 128;
const MAX_SUBJECT_LENGTH = 200;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Thrown for invalid caller input; API routes must turn this into a 400. */
export class BillingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BillingValidationError";
  }
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function clampLimit(limit: number): number {
  if (!Number.isSafeInteger(limit)) return 50;
  return Math.min(200, Math.max(1, limit));
}

function toSubscriptionSummary(row: {
  id: string;
  planCode: string;
  status: string;
  provider: string;
  providerRef: string | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  createdAt: Date;
}): SubscriptionSummary {
  return {
    id: row.id,
    planCode: row.planCode,
    status: row.status,
    provider: row.provider,
    providerRef: row.providerRef,
    currentPeriodStart: iso(row.currentPeriodStart),
    currentPeriodEnd: iso(row.currentPeriodEnd),
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    createdAt: row.createdAt.toISOString(),
  };
}

function toSupportCaseSummary(row: {
  id: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
}): SupportCaseSummary {
  return {
    id: row.id,
    subject: row.subject,
    category: row.category,
    status: row.status,
    priority: row.priority,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    resolvedAt: iso(row.resolvedAt),
  };
}

/**
 * The organisation's latest subscription with its plan, or null. "Current" is
 * the most recently created row; there is no hidden "active wins" fallback
 * that could resurrect a cancelled subscription.
 */
export async function getCurrentSubscription(organizationId: string) {
  if (!organizationId) throw new BillingValidationError("organizationId is required");
  return await db.organizationSubscription.findFirst({
    where: { organizationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { plan: true },
  });
}

/**
 * Whether `feature` has a configured limit for this organisation.
 *
 * Returns `{ configured: false, limit: null }` when there is no subscription,
 * the status is not `active`/`trialing`, the plan is inactive, the limits blob
 * is unreadable, or the feature is absent. Callers must not treat "not
 * configured" as "unlimited"; that is the direction of the fail-closed rule.
 */
export async function resolveEntitlement(organizationId: string, feature: string): Promise<Entitlement> {
  if (!FEATURE_KEY_RE.test(feature)) return { configured: false, limit: null };
  const subscription = await getCurrentSubscription(organizationId);
  if (!subscription) return { configured: false, limit: null };
  if (!isEntitledStatus(subscription.status)) return { configured: false, limit: null };
  if (!subscription.plan.active) return { configured: false, limit: null };
  const limits = parsePlanLimits(subscription.plan.limitsJson);
  const limit = limits?.[feature];
  if (typeof limit !== "number") return { configured: false, limit: null };
  return { configured: true, limit };
}

export interface RecordedUsage {
  id: string;
  metric: string;
  quantity: number;
  occurredAt: string;
}

export interface RecordUsageResult {
  /** false when an idempotency key matched an earlier event (the event is that one). */
  recorded: boolean;
  event: RecordedUsage;
}

function toRecordedUsage(row: { id: string; metric: string; quantity: number; occurredAt: Date }): RecordedUsage {
  return {
    id: row.id,
    metric: row.metric,
    quantity: row.quantity,
    occurredAt: row.occurredAt.toISOString(),
  };
}

/**
 * Record one usage event (metric + positive integer quantity) for an
 * organisation. If `idempotencyKey` repeats a key already stored for the same
 * organisation and metric, the existing event is returned with
 * `recorded: false` and no second row is written.
 */
export async function recordUsage(
  organizationId: string,
  metric: string,
  quantity = 1,
  idempotencyKey?: string | null,
): Promise<RecordUsageResult> {
  if (!organizationId) throw new BillingValidationError("organizationId is required");
  if (!FEATURE_KEY_RE.test(metric)) {
    throw new BillingValidationError("metric must match [a-z][a-z0-9_.-]{0,63}");
  }
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new BillingValidationError(`quantity must be an integer between 1 and ${MAX_QUANTITY}`);
  }
  const key =
    idempotencyKey === undefined || idempotencyKey === null ? null : idempotencyKey;
  if (key !== null && (key.length < 1 || key.length > MAX_IDEMPOTENCY_KEY_LENGTH)) {
    throw new BillingValidationError(
      `idempotencyKey must be 1..${MAX_IDEMPOTENCY_KEY_LENGTH} characters`,
    );
  }

  if (key) {
    const existing = await db.usageEvent.findFirst({
      where: { organizationId, metric, idempotencyKey: key },
    });
    if (existing) return { recorded: false, event: toRecordedUsage(existing) };
  }

  try {
    const row = await db.usageEvent.create({
      data: { organizationId, metric, quantity, idempotencyKey: key },
    });
    return { recorded: true, event: toRecordedUsage(row) };
  } catch (error) {
    // A concurrent request with the same idempotency key can win the unique
    // constraint between our lookup and insert. Treat that as the same no-op.
    if (key && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await db.usageEvent.findFirst({
        where: { organizationId, metric, idempotencyKey: key },
      });
      if (existing) return { recorded: false, event: toRecordedUsage(existing) };
    }
    throw error;
  }
}

/** Sum of recorded quantities per metric for one organisation (optionally since a date). */
export async function usageSummary(
  organizationId: string,
  options: { since?: Date } = {},
): Promise<UsageSummary[]> {
  if (!organizationId) throw new BillingValidationError("organizationId is required");
  const rows = await db.usageEvent.groupBy({
    by: ["metric"],
    where: {
      organizationId,
      ...(options.since ? { occurredAt: { gte: options.since } } : {}),
    },
    _sum: { quantity: true },
  });
  return rows
    .map((row) => ({ metric: row.metric, total: row._sum.quantity ?? 0 }))
    .filter((row) => row.total !== 0)
    .sort((a, b) => a.metric.localeCompare(b.metric));
}

/** Invoice history for one organisation, newest first. */
export async function listInvoices(organizationId: string, limit = 50): Promise<InvoiceSummary[]> {
  if (!organizationId) throw new BillingValidationError("organizationId is required");
  const rows = await db.billingInvoice.findMany({
    where: { organizationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: clampLimit(limit),
  });
  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    status: row.status,
    amountMinor: row.amountMinor,
    currency: row.currency,
    issuedAt: iso(row.issuedAt),
    dueAt: iso(row.dueAt),
    paidAt: iso(row.paidAt),
    createdAt: row.createdAt.toISOString(),
  }));
}

export interface NewSupportCase {
  subject: string;
  category?: string;
  priority?: string;
}

/** Create a support record. The status always starts `open`; no patient link exists. */
export async function createSupportCase(
  organizationId: string,
  input: NewSupportCase,
): Promise<SupportCaseSummary> {
  if (!organizationId) throw new BillingValidationError("organizationId is required");
  const subject = typeof input.subject === "string" ? input.subject.trim() : "";
  if (!subject || subject.length > MAX_SUBJECT_LENGTH || CONTROL_CHARS.test(subject)) {
    throw new BillingValidationError(
      `subject must be 1..${MAX_SUBJECT_LENGTH} printable characters`,
    );
  }
  const category = input.category ?? "general";
  if (!isSupportCategory(category)) throw new BillingValidationError("unknown support category");
  const priority = input.priority ?? "normal";
  if (!isSupportPriority(priority)) throw new BillingValidationError("unknown support priority");
  const row = await db.supportCase.create({
    data: { organizationId, subject, category, priority },
  });
  return toSupportCaseSummary(row);
}

/** Support records for one organisation, newest first. */
export async function listSupportCases(
  organizationId: string,
  limit = 50,
): Promise<SupportCaseSummary[]> {
  if (!organizationId) throw new BillingValidationError("organizationId is required");
  const rows = await db.supportCase.findMany({
    where: { organizationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: clampLimit(limit),
  });
  return rows.map(toSupportCaseSummary);
}

function toPlanSummary(plan: {
  code: string;
  name: string;
  description: string;
  priceMinor: number | null;
  currency: string;
  billingInterval: string;
  limitsJson: string;
  active: boolean;
}): PlanSummary {
  return {
    code: plan.code,
    name: plan.name,
    description: plan.description,
    priceMinor: plan.priceMinor,
    currency: plan.currency,
    billingInterval: plan.billingInterval,
    limits: parsePlanLimits(plan.limitsJson),
    active: plan.active,
  };
}

/** The whole billing overview for one organisation, safe to render for an admin. */
export async function getBillingOverview(organizationId: string): Promise<BillingOverview> {
  if (!organizationId) throw new BillingValidationError("organizationId is required");
  const subscription = await getCurrentSubscription(organizationId);
  const [usage, invoices, supportCases] = await Promise.all([
    usageSummary(organizationId),
    listInvoices(organizationId, 20),
    listSupportCases(organizationId, 20),
  ]);
  const provider = getBillingProvider();
  return {
    organizationId,
    subscription: subscription ? toSubscriptionSummary(subscription) : null,
    plan: subscription ? toPlanSummary(subscription.plan) : null,
    usage,
    invoices,
    supportCases,
    paymentCollection: { enabled: provider.collectsPayment, provider: provider.id },
  };
}

/** Re-exported so callers validate a plan limits blob through one function. */
export { parsePlanLimits, MAX_LIMIT_VALUE };
