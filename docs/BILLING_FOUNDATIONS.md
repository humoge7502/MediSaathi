# BILLING_FOUNDATIONS — what exists, what does not (Phase Nine, P9-2)

**Document ID:** BILL-FND-001
**Date:** 2026-12-28
**Status:** technical foundation and read-only billing overview UI implemented and
tested; **payment collection is disabled and no commercial terms are approved.**

## What was built

Additive Prisma models in `apps/web/prisma/schema.prisma`:

| Model | Purpose | Notes |
|---|---|---|
| `BillingPlan` | A subscription plan catalogue entry | `code` is the stable id; `priceMinor` is **nullable** (NULL until a human approves a price — HRD-16); `active` defaults **false**; `limitsJson` holds feature → non-negative integer limits. **No plan is seeded.** |
| `OrganizationSubscription` | One organisation's subscription | status token (`SUBSCRIPTION_STATUSES`: incomplete/trialing/active/past_due/paused/canceled); `provider` defaults `none`; links a plan by code. Organisations may have several rows; the newest row is the current one (no hidden "active wins" rule). |
| `UsageEvent` | Usage measurement | org + metric + positive quantity + `occurredAt`; optional caller idempotency key, unique per (org, metric, key). Never patient data. |
| `BillingInvoice` | Invoice history | org + number (unique per org), status (draft/open/paid/void/uncollectible), amount in minor units, currency, issued/due/paid dates, optional subscription link. Records only — nothing issues or charges. |
| `SupportCase` | Customer support records | org + short subject + category + priority + status; no patient link. |

Service layer `apps/web/src/lib/billing/`:

- `types.ts` — lifecycle vocabularies, `parsePlanLimits`, summaries and the
  `BillingOverview` shape. `parsePlanLimits` returns `null` for anything
  malformed; **null means "not configured", never "unlimited"**.
- `service.ts` — every function takes an explicit `organizationId` and every
  query filters by it:
  - `getCurrentSubscription(org)` — latest row with its plan.
  - `resolveEntitlement(org, feature)` — `configured/limit`; grants a limit only
    when the **latest** subscription is `active` or `trialing`, its plan is
    `active`, the limits blob parses, and the feature is present.
  - `recordUsage(org, metric, quantity, idempotencyKey?)` — validated; a repeated
    idempotency key returns the original event with `recorded: false` and writes
    no second row.
  - `usageSummary(org, { since? })` — sums per metric.
  - `listInvoices(org, limit?)`, `createSupportCase(org, input)`,
    `listSupportCases(org, limit?)` — org-scoped, newest first, validated input.
  - `getBillingOverview(org)` — subscription + plan + usage totals + recent
    invoices + recent support cases + `paymentCollection: { enabled, provider }`.
- `provider.ts` — `BillingProvider` interface with exactly one implementation,
  `disabledBillingProvider`: `startCheckout()` and `reportUsage()` always return
  `{ ok: false, code: "payment_collection_disabled" }`. There is **no gateway
  client, no API key, and no environment switch** that can enable charging
  (setting `MEDISAATHI_ENABLE_PAYMENT_COLLECTION=1` or a provider name is
  ignored, pinned by a test).

API route `GET /api/billing/overview` (`apps/web/src/app/api/billing/overview/route.ts`):

- admin capability only (`guardWith("admin")` — owner/admin; provisional policy
  HRD-18); the organisation comes from the authenticated principal, never the
  request; read-only; errors return a safe 503.

Tests `apps/web/tests/billing.test.ts` (22 tests): org isolation for every
entity; the shipped catalogue is empty; no price/inactive defaults; malformed
limits grant nothing; canceled/past_due/paused/inactive plans grant nothing;
latest subscription wins; usage sums, idempotency and validation; invoice/support
scoping; support validation; provider refusal including an attempted env switch;
overview content; the route returns only the caller's organisation.

## Billing overview UI (2026-12-29)

`apps/web/src/components/app/billing-overview.tsx` is mounted in the Team tab.
It reads the admin-only `GET /api/billing/overview` and renders payment-collection
status, subscription, plan (price and limits shown as "not configured" when
null), usage totals, recent invoices and support cases. Loading uses skeleton
blocks; an API failure shows an unavailable message. The panel is read-only: no
plan/subscription creation, pricing/limit invention, usage recording or payment
button. The Team e2e asserts the Billing overview heading and "Payment
collection: disabled"; WCAG 2.2 and theme loops pass locally. Full web suite
after this UI: 763 tests / 49 files / 12 311 assertions, 0 fail; API 600.

## What is NOT built / not decided

- **No payment collection.** No Stripe/Razorpay/Chargebee integration, checkout,
  webhook, tax, proration or dunning. Enabling it needs founder/legal approvals:
  entity (HRD-15), tax, commercial terms, pricing (HRD-16).
- **No seeded plans or prices** — any plan row must be entered by an authorised
  operator. This build exposes no API to create/update plans or subscriptions.
- **No plan-limit enforcement** in any existing product route. `resolveEntitlement`
  is available and tested; wiring it into verify/plan/queue limits is a product
  and commercial decision (what happens when a clinic exceeds a limit is a
  workflow decision, not an engineering guess).
- No UI for creating/updating plans or subscriptions, collecting payment or
  support-case management; the read-only Team tab Billing overview exists (see
  above).
- **No usage metering calls** from product routes; the `recordUsage` API exists
  but nothing invokes it yet.
- No billing audit log entries or approvals workflow specific to billing.

See `docs/MASTER_EXECUTION_TRACKER.md` (P9-2), `docs/RELEASE_READINESS.md` and
`docs/HUMAN_REQUIRED_DECISIONS.md` (HRD-15/16).
