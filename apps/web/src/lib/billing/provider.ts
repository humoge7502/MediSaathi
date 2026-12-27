/**
 * Billing-provider interface (Phase Nine, P9-2).
 *
 * This file defines the SHAPE a future payment/subscription integration would
 * have, and ships exactly one implementation: a disabled provider that refuses
 * every operation. There is no Stripe/Razorpay/Chargebee client here, no API
 * key, and no environment switch that could turn charging on.
 *
 * WHY NO ENVIRONMENT SWITCH. The mandate is explicit: do not activate payment
 * collection until the legal entity, tax, commercial terms and pricing have
 * been approved by the founder (HRD-15/16). A flag like
 * MEDISAATHI_ENABLE_PAYMENT_COLLECTION=1 would let a deployment start charging
 * without those approvals being recorded anywhere. Adding a provider must be a
 * reviewed code change that points at a recorded human decision.
 *
 * Environment variables that could plausibly enable payment collection are
 * IGNORED by `getBillingProvider()` — pinned by the billing tests.
 */
export type ProviderResult =
  | { ok: true; reference?: string }
  | { ok: false; code: "payment_collection_disabled"; reason: string };

export interface CheckoutRequest {
  organizationId: string;
  planCode: string;
}

export interface UsageReportRequest {
  organizationId: string;
  metric: string;
  quantity: number;
}

export interface BillingProvider {
  readonly id: string;
  readonly collectsPayment: boolean;
  startCheckout(request: CheckoutRequest): Promise<ProviderResult>;
  reportUsage(request: UsageReportRequest): Promise<ProviderResult>;
}

const DISABLED: ProviderResult = {
  ok: false,
  code: "payment_collection_disabled",
  reason:
    "Payment collection is disabled: no payment provider is integrated and no commercial terms are approved.",
};

export const disabledBillingProvider: BillingProvider = {
  id: "disabled",
  collectsPayment: false,
  async startCheckout(): Promise<ProviderResult> {
    return DISABLED;
  },
  async reportUsage(): Promise<ProviderResult> {
    return DISABLED;
  },
};

/**
 * The provider this build uses. Always the disabled one: there is no
 * integration to select. Kept as a function so a future approved provider has
 * one obvious place to be wired in.
 */
export function getBillingProvider(): BillingProvider {
  return disabledBillingProvider;
}

/** True only if a provider that can collect payments is configured. Always false today. */
export function paymentCollectionEnabled(): boolean {
  return getBillingProvider().collectsPayment;
}
