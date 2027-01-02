/**
 * Billing vocabulary and value types (Phase Nine technical foundations, P9-2).
 *
 * NOTHING HERE IS A COMMERCIAL DECISION. These are standard lifecycle tokens
 * (draft/open/paid/void, active/trialing/canceled) and the parsing rules for
 * plan-limit data. No price, tier, discount or limit value is defined in code:
 * a plan row is entered by an operator and starts inactive with a NULL price.
 *
 * The entitlement rule is deliberately fail-closed in one direction only: a
 * limit that is absent or unreadable resolves to "not configured", never to
 * "unlimited". Callers must check `configured` before relying on `limit`.
 */
export const FEATURE_KEY_RE = /^[a-z][a-z0-9_.-]{0,63}$/;

export const SUBSCRIPTION_STATUSES = [
  "incomplete",
  "trialing",
  "active",
  "past_due",
  "paused",
  "canceled",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export function isSubscriptionStatus(value: unknown): value is SubscriptionStatus {
  return typeof value === "string" && (SUBSCRIPTION_STATUSES as readonly string[]).includes(value);
}

/** Only these statuses grant plan limits. `past_due` and `paused` do not. */
export const ENTITLED_STATUSES: ReadonlySet<string> = new Set(["active", "trialing"]);

export function isEntitledStatus(status: string): boolean {
  return ENTITLED_STATUSES.has(status);
}

export const INVOICE_STATUSES = ["draft", "open", "paid", "void", "uncollectible"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const SUPPORT_STATUSES = ["open", "pending", "resolved", "closed"] as const;
export const SUPPORT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export const SUPPORT_CATEGORIES = [
  "general",
  "billing",
  "access",
  "technical",
  "privacy",
  "clinical_safety",
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export function isSupportCategory(value: unknown): value is SupportCategory {
  return typeof value === "string" && (SUPPORT_CATEGORIES as readonly string[]).includes(value);
}

export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

export function isSupportPriority(value: unknown): value is SupportPriority {
  return typeof value === "string" && (SUPPORT_PRIORITIES as readonly string[]).includes(value);
}

/** Feature -> non-negative integer limit. */
export type PlanLimits = Record<string, number>;

/** Upper bound for a limit value; keeps the JSON and arithmetic sane. */
export const MAX_LIMIT_VALUE = 1_000_000_000;

/**
 * Parse a plan's `limitsJson`. Returns `null` for anything unreadable or
 * malformed — including a non-integer, a negative number, an unknown key shape
 * or an array. `null` means "not configured", never "unlimited": an
 * unreadable plan must not grant an entitlement.
 */
export function parsePlanLimits(raw: string): PlanLimits | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const out: PlanLimits = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!FEATURE_KEY_RE.test(key)) return null;
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > MAX_LIMIT_VALUE) {
      return null;
    }
    out[key] = value;
  }
  return out;
}

/** Result of an entitlement lookup. `configured: false` means "do not rely on a limit". */
export interface Entitlement {
  configured: boolean;
  limit: number | null;
}

export interface PlanSummary {
  code: string;
  name: string;
  description: string;
  priceMinor: number | null;
  currency: string;
  billingInterval: string;
  limits: PlanLimits | null;
  active: boolean;
}

export interface SubscriptionSummary {
  id: string;
  planCode: string;
  status: string;
  provider: string;
  providerRef: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  createdAt: string;
}

export interface InvoiceSummary {
  id: string;
  number: string;
  status: string;
  amountMinor: number;
  currency: string;
  issuedAt: string | null;
  dueAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface UsageSummary {
  metric: string;
  total: number;
}

export interface SupportCaseSummary {
  id: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

/** What GET /api/billing/overview returns for one organisation. */
export interface BillingOverview {
  organizationId: string;
  subscription: SubscriptionSummary | null;
  plan: PlanSummary | null;
  usage: UsageSummary[];
  invoices: InvoiceSummary[];
  supportCases: SupportCaseSummary[];
  paymentCollection: { enabled: boolean; provider: string };
}
