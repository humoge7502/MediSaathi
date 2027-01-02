/**
 * B2B billing foundations (Phase Nine, P9-2).
 *
 * These tests pin the properties the foundation must have before anything is
 * allowed to depend on it:
 *  - every query is organisation-scoped (a second clinic's subscription,
 *    usage, invoice or support record is unreachable);
 *  - no plan/price/limit is invented: the shipped catalogue is empty, a new
 *    plan has no price and is inactive by default;
 *  - entitlements are fail-closed: only `active`/`trialing` on an active plan
 *    with a parseable integer limit grants anything, and a malformed limit
 *    blob grants nothing (never "unlimited");
 *  - usage measurement sums per metric, is idempotent on a repeated key and
 *    rejects invalid metrics/quantities;
 *  - the payment-provider interface has exactly one implementation and it
 *    refuses every operation — no environment variable can enable charging;
 *  - the admin-only overview route returns only the caller's organisation.
 */
import { afterAll, afterEach, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-billing-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const svc = await import("@/lib/billing/service");
const { parsePlanLimits } = await import("@/lib/billing/types");
const { getBillingProvider, paymentCollectionEnabled, disabledBillingProvider } = await import(
  "@/lib/billing/provider"
);

const ORG_A = "org_billing_a";
const ORG_B = "org_billing_b";
const DEMO = "org_demo";
const ACTIVE_PLAN = "test_provisional_active";
const INACTIVE_PLAN = "test_provisional_inactive";
const BAD_LIMITS_PLAN = "test_provisional_bad_limits";
const UNREADABLE_PLAN = "test_provisional_unreadable";

let seededPlanCount = -1;
let aVerificationsTotal = 0;

async function expectBillingError(promise: Promise<unknown>, part: string) {
  let error: unknown;
  try {
    await promise;
  } catch (e) {
    error = e;
  }
  expect(error).toBeInstanceOf(svc.BillingValidationError);
  expect((error as Error).message).toContain(part);
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  // Measured BEFORE any test seeds a plan: the application seeds none.
  seededPlanCount = await db.billingPlan.count();

  // Bun runs every test file in one process against a shared Prisma client
  // (see tests/helpers/fixtures.ts), so `org_demo` may already exist and its
  // data may be read by other suites. Upsert it, never assume a fresh DB for
  // the sentinel org, and never delete it in cleanup.
  await db.organization.upsert({
    where: { id: ORG_A },
    update: { name: "Billing clinic A" },
    create: { id: ORG_A, name: "Billing clinic A" },
  });
  await db.organization.upsert({
    where: { id: ORG_B },
    update: { name: "Billing clinic B" },
    create: { id: ORG_B, name: "Billing clinic B" },
  });
  await db.organization.upsert({
    where: { id: DEMO },
    update: {},
    create: { id: DEMO, name: "Demo clinic" },
  });

  // Idempotent seeding: clear only this file's own rows first (safe if an
  // earlier interrupted run left any behind).
  await db.supportCase.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.supportCase.deleteMany({ where: { organizationId: DEMO, subject: "Demo support case" } });
  await db.billingInvoice.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.billingInvoice.deleteMany({ where: { organizationId: DEMO, number: "INV-D-001" } });
  await db.usageEvent.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.usageEvent.deleteMany({ where: { organizationId: DEMO, metric: "verifications", quantity: 2 } });
  await db.organizationSubscription.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.organizationSubscription.deleteMany({ where: { organizationId: DEMO, planCode: ACTIVE_PLAN } });

  // The plan deliberately carries NO price: pricing is an unapproved founder
  // decision (HRD-16), so the foundation must work with priceMinor = null.
  await db.billingPlan.upsert({
    where: { code: ACTIVE_PLAN },
    update: { limitsJson: JSON.stringify({ patients: 250, clinicians: 10 }), active: true },
    create: {
      code: ACTIVE_PLAN,
      name: "Provisional active plan (no price entered)",
      limitsJson: JSON.stringify({ patients: 250, clinicians: 10 }),
      active: true,
    },
  });
  await db.billingPlan.upsert({
    where: { code: INACTIVE_PLAN },
    update: { limitsJson: JSON.stringify({ patients: 10 }), active: false },
    create: { code: INACTIVE_PLAN, name: "Inactive plan", limitsJson: JSON.stringify({ patients: 10 }), active: false },
  });
  await db.billingPlan.upsert({
    where: { code: BAD_LIMITS_PLAN },
    update: { limitsJson: JSON.stringify({ patients: "lots" }), active: true },
    create: { code: BAD_LIMITS_PLAN, name: "Bad limits", limitsJson: JSON.stringify({ patients: "lots" }), active: true },
  });
  await db.billingPlan.upsert({
    where: { code: UNREADABLE_PLAN },
    update: { limitsJson: "not json", active: true },
    create: { code: UNREADABLE_PLAN, name: "Unreadable limits", limitsJson: "not json", active: true },
  });

  // A: active subscription on the active plan.
  await db.organizationSubscription.create({
    data: { organizationId: ORG_A, planCode: ACTIVE_PLAN, status: "active" },
  });
  // B: an old ACTIVE subscription followed by a newer CANCELED one. The latest
  // row must win; there is no hidden "prefer active" rule that resurrects it.
  await db.organizationSubscription.create({
    data: { organizationId: ORG_B, planCode: ACTIVE_PLAN, status: "active", createdAt: new Date(Date.now() - 86_400_000) },
  });
  await db.organizationSubscription.create({
    data: { organizationId: ORG_B, planCode: ACTIVE_PLAN, status: "canceled" },
  });
  // Demo org: active subscription so the admin overview route has data to show.
  await db.organizationSubscription.create({
    data: { organizationId: DEMO, planCode: ACTIVE_PLAN, status: "active" },
  });

  await db.billingInvoice.create({
    data: { organizationId: ORG_A, number: "INV-A-001", status: "paid", amountMinor: 100, issuedAt: new Date(Date.now() - 86_400_000) },
  });
  await db.billingInvoice.create({
    data: { organizationId: ORG_A, number: "INV-A-002", status: "open", amountMinor: 2500 },
  });
  await db.billingInvoice.create({
    data: { organizationId: ORG_B, number: "INV-B-001", status: "paid", amountMinor: 9999 },
  });
  await db.billingInvoice.create({
    data: { organizationId: DEMO, number: "INV-D-001", status: "draft", amountMinor: 0 },
  });

  await svc.createSupportCase(ORG_A, { subject: "Cannot sign in", category: "access", priority: "high" });
  await svc.createSupportCase(ORG_B, { subject: "Other clinic's issue" });
  await svc.createSupportCase(DEMO, { subject: "Demo support case" });

  await svc.recordUsage(ORG_B, "verifications", 9);
  await svc.recordUsage(DEMO, "verifications", 2);
  // `prisma db push` can take >20 s under a full-suite run (the default hook
  // timeout); other DB-backed suites pass the same explicit bound.
}, 120_000);

afterEach(() => {
  delete process.env.MEDISAATHI_ENABLE_PAYMENT_COLLECTION;
});

afterAll(async () => {
  // Scoped cleanup only: other suites share this database (and org_demo).
  // Remove this file's rows by org/plan/invoice number; never delete org_demo,
  // never deleteMany the whole table.
  await db.supportCase.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.supportCase.deleteMany({ where: { organizationId: DEMO, subject: "Demo support case" } });
  await db.billingInvoice.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.billingInvoice.deleteMany({ where: { organizationId: DEMO, number: "INV-D-001" } });
  await db.usageEvent.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.usageEvent.deleteMany({ where: { organizationId: DEMO, metric: "verifications", quantity: 2 } });
  await db.organizationSubscription.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.organizationSubscription.deleteMany({ where: { organizationId: DEMO, planCode: ACTIVE_PLAN } });
  await db.billingPlan.deleteMany({
    where: { code: { in: [ACTIVE_PLAN, INACTIVE_PLAN, BAD_LIMITS_PLAN, UNREADABLE_PLAN] } },
  });
  await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
}, 60_000);

describe("plan catalogue and limits (no invented commercial terms)", () => {
  test("the application seeds no plans", () => {
    expect(seededPlanCount).toBe(0);
  });

  test("a newly created plan has no price and is inactive by default", async () => {
    const created = await db.billingPlan.create({ data: { code: "test_defaults", name: "Defaults" } });
    expect(created.priceMinor).toBeNull();
    expect(created.active).toBe(false);
    expect(created.limitsJson).toBe("{}");
    await db.billingPlan.delete({ where: { code: "test_defaults" } });
  });

  test("parsePlanLimits accepts non-negative integer limits", () => {
    expect(parsePlanLimits(JSON.stringify({ patients: 250 }))).toEqual({ patients: 250 });
    expect(parsePlanLimits("{}")).toEqual({});
    expect(parsePlanLimits(JSON.stringify({ a: 0 }))).toEqual({ a: 0 });
  });

  test("parsePlanLimits returns null (never unlimited) for anything malformed", () => {
    expect(parsePlanLimits("not json")).toBeNull();
    expect(parsePlanLimits("[]")).toBeNull();
    expect(parsePlanLimits("null")).toBeNull();
    expect(parsePlanLimits(JSON.stringify({ patients: "lots" }))).toBeNull();
    expect(parsePlanLimits(JSON.stringify({ patients: -1 }))).toBeNull();
    expect(parsePlanLimits(JSON.stringify({ patients: 1.5 }))).toBeNull();
    expect(parsePlanLimits(JSON.stringify({ "Bad Key": 1 }))).toBeNull();
  });
});

describe("entitlements are fail-closed", () => {
  test("an active subscription on an active plan resolves its configured limits", async () => {
    expect(await svc.resolveEntitlement(ORG_A, "patients")).toEqual({ configured: true, limit: 250 });
    expect(await svc.resolveEntitlement(ORG_A, "clinicians")).toEqual({ configured: true, limit: 10 });
  });

  test("an unconfigured feature is 'not configured', not unlimited", async () => {
    expect(await svc.resolveEntitlement(ORG_A, "storage_gb")).toEqual({ configured: false, limit: null });
    expect(await svc.resolveEntitlement(ORG_A, "Not A Key")).toEqual({ configured: false, limit: null });
  });

  test("the latest subscription decides: a newer canceled row grants nothing", async () => {
    expect(await svc.resolveEntitlement(ORG_B, "patients")).toEqual({ configured: false, limit: null });
  });

  test("an organisation with no subscription has no entitlement", async () => {
    const org = await db.organization.create({ data: { id: "org_billing_none", name: "None" } });
    expect(await svc.resolveEntitlement(org.id, "patients")).toEqual({ configured: false, limit: null });
    await db.organization.delete({ where: { id: org.id } });
  });

  test("inactive statuses and inactive/malformed plans grant nothing", async () => {
    for (const planCode of [INACTIVE_PLAN, BAD_LIMITS_PLAN, UNREADABLE_PLAN]) {
      const org = await db.organization.create({
        data: { id: `org_ent_${planCode}`, name: `Ent ${planCode}` },
      });
      for (const status of ["incomplete", "past_due", "paused"]) {
        await db.organizationSubscription.deleteMany({ where: { organizationId: org.id } });
        await db.organizationSubscription.create({
          data: { organizationId: org.id, planCode, status },
        });
        expect(await svc.resolveEntitlement(org.id, "patients")).toEqual({ configured: false, limit: null });
      }
      await db.organizationSubscription.deleteMany({ where: { organizationId: org.id } });
      await db.organization.delete({ where: { id: org.id } });
    }
  });

  test("a trialing subscription grants limits too", async () => {
    const org = await db.organization.create({ data: { id: "org_ent_trial", name: "Trial" } });
    await db.organizationSubscription.create({
      data: { organizationId: org.id, planCode: ACTIVE_PLAN, status: "trialing" },
    });
    expect(await svc.resolveEntitlement(org.id, "patients")).toEqual({ configured: true, limit: 250 });
    await db.organizationSubscription.deleteMany({ where: { organizationId: org.id } });
    await db.organization.delete({ where: { id: org.id } });
  });
});

describe("usage measurement", () => {
  test("records events, sums them per metric and keeps organisations separate", async () => {
    await svc.recordUsage(ORG_A, "verifications", 3, "a-seed-1");
    await svc.recordUsage(ORG_A, "verifications", 2);
    await svc.recordUsage(ORG_A, "plans_started", 1);
    const summaryA = await svc.usageSummary(ORG_A);
    expect(summaryA).toEqual([
      { metric: "plans_started", total: 1 },
      { metric: "verifications", total: 5 },
    ]);
    aVerificationsTotal = 5;
    const summaryB = await svc.usageSummary(ORG_B);
    expect(summaryB).toEqual([{ metric: "verifications", total: 9 }]);
  });

  test("repeating an idempotency key is a no-op and returns the original event", async () => {
    const first = await db.usageEvent.findFirst({
      where: { organizationId: ORG_A, metric: "verifications", idempotencyKey: "a-seed-1" },
    });
    expect(first).not.toBeNull();
    const again = await svc.recordUsage(ORG_A, "verifications", 3, "a-seed-1");
    expect(again.recorded).toBe(false);
    expect(again.event.id).toBe(first!.id);
    const summary = await svc.usageSummary(ORG_A);
    expect(summary.find((s) => s.metric === "verifications")!.total).toBe(aVerificationsTotal);
  });

  test("the same idempotency key in a different organisation is its own event", async () => {
    const res = await svc.recordUsage(ORG_B, "verifications", 1, "a-seed-1");
    expect(res.recorded).toBe(true);
    expect((await svc.usageSummary(ORG_B))[0]).toEqual({ metric: "verifications", total: 10 });
    await db.usageEvent.delete({ where: { id: res.event.id } });
  });

  test("usageSummary honours a since date", async () => {
    const old = await db.usageEvent.create({
      data: { organizationId: ORG_A, metric: "sessions", quantity: 4, occurredAt: new Date(Date.now() - 86_400_000) },
    });
    await svc.recordUsage(ORG_A, "sessions", 2);
    const all = await svc.usageSummary(ORG_A);
    expect(all.find((s) => s.metric === "sessions")!.total).toBe(6);
    const recent = await svc.usageSummary(ORG_A, { since: new Date(Date.now() - 3_600_000) });
    expect(recent.find((s) => s.metric === "sessions")!.total).toBe(2);
    await db.usageEvent.delete({ where: { id: old.id } });
  });

  test("recordUsage rejects invalid input", async () => {
    await expectBillingError(svc.recordUsage(ORG_A, "Bad Metric", 1), "metric");
    await expectBillingError(svc.recordUsage(ORG_A, "verifications", 0), "quantity");
    await expectBillingError(svc.recordUsage(ORG_A, "verifications", -2), "quantity");
    await expectBillingError(svc.recordUsage(ORG_A, "verifications", 1.5), "quantity");
    await expectBillingError(svc.recordUsage(ORG_A, "verifications", 1_000_001), "quantity");
    await expectBillingError(svc.recordUsage(ORG_A, "verifications", 1, ""), "idempotencyKey");
  });
});

describe("invoice history and support records", () => {
  test("invoices are organisation-scoped, newest first, and the limit is clamped", async () => {
    const invoices = await svc.listInvoices(ORG_A);
    expect(invoices.map((i) => i.number)).toEqual(["INV-A-002", "INV-A-001"]);
    expect(invoices.some((i) => i.number === "INV-B-001")).toBe(false);
    expect((await svc.listInvoices(ORG_A, 1)).length).toBe(1);
    expect((await svc.listInvoices(ORG_B)).map((i) => i.number)).toEqual(["INV-B-001"]);
  });

  test("support cases are organisation-scoped and default to open/normal/general", async () => {
    const casesA = await svc.listSupportCases(ORG_A);
    expect(casesA.length).toBe(1);
    expect(casesA[0]).toMatchObject({ subject: "Cannot sign in", category: "access", priority: "high", status: "open" });
    const casesB = await svc.listSupportCases(ORG_B);
    expect(casesB.map((c) => c.subject)).toEqual(["Other clinic's issue"]);
    expect(casesB[0]).toMatchObject({ category: "general", priority: "normal", status: "open" });
  });

  test("createSupportCase rejects invalid input and never accepts a status", async () => {
    await expectBillingError(svc.createSupportCase(ORG_A, { subject: "" }), "subject");
    await expectBillingError(svc.createSupportCase(ORG_A, { subject: "x".repeat(201) }), "subject");
    await expectBillingError(svc.createSupportCase(ORG_A, { subject: "line\nbreak" }), "subject");
    await expectBillingError(svc.createSupportCase(ORG_A, { subject: "ok", category: "nonsense" }), "category");
    await expectBillingError(svc.createSupportCase(ORG_A, { subject: "ok", priority: "nonsense" }), "priority");
  });
});

describe("payment collection is disabled", () => {
  test("the only provider refuses checkout and usage reporting", async () => {
    const provider = getBillingProvider();
    expect(provider).toBe(disabledBillingProvider);
    expect(provider.collectsPayment).toBe(false);
    expect(paymentCollectionEnabled()).toBe(false);
    const checkout = await provider.startCheckout({ organizationId: ORG_A, planCode: ACTIVE_PLAN });
    expect(checkout.ok).toBe(false);
    if (!checkout.ok) expect(checkout.code).toBe("payment_collection_disabled");
    const usage = await provider.reportUsage({ organizationId: ORG_A, metric: "verifications", quantity: 1 });
    expect(usage.ok).toBe(false);
  });

  test("an environment flag cannot enable payment collection", async () => {
    process.env.MEDISAATHI_ENABLE_PAYMENT_COLLECTION = "1";
    process.env.MEDISAATHI_BILLING_PROVIDER = "stripe";
    expect(paymentCollectionEnabled()).toBe(false);
    process.env.MEDISAATHI_BILLING_PROVIDER = "razorpay";
    expect(getBillingProvider().collectsPayment).toBe(false);
    delete process.env.MEDISAATHI_BILLING_PROVIDER;
  });
});

describe("billing overview (service and admin route)", () => {
  test("the service overview is scoped to the organisation and reports payment collection off", async () => {
    const overview = await svc.getBillingOverview(ORG_A);
    expect(overview.organizationId).toBe(ORG_A);
    expect(overview.subscription?.planCode).toBe(ACTIVE_PLAN);
    expect(overview.subscription?.status).toBe("active");
    expect(overview.plan?.priceMinor).toBeNull();
    expect(overview.plan?.limits).toEqual({ patients: 250, clinicians: 10 });
    expect(overview.usage).toEqual([
      { metric: "plans_started", total: 1 },
      { metric: "sessions", total: 2 },
      { metric: "verifications", total: 5 },
    ]);
    expect(overview.invoices.map((i) => i.number)).toEqual(["INV-A-002", "INV-A-001"]);
    expect(overview.supportCases.map((c) => c.subject)).toEqual(["Cannot sign in"]);
    expect(overview.paymentCollection).toEqual({ enabled: false, provider: "disabled" });
    // Nothing from clinic B leaks into A's overview.
    expect(JSON.stringify(overview)).not.toContain("INV-B-001");
    expect(JSON.stringify(overview)).not.toContain("Other clinic's issue");
  });

  test("GET /api/billing/overview returns the caller's organisation only", async () => {
    const { GET } = await import("@/app/api/billing/overview/route");
    const res = await GET();
    const body = (await res.json()) as { ok: boolean; data?: { organizationId: string; invoices: { number: string }[]; paymentCollection: { enabled: boolean } } };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    // In a bare bun test there is no Next request scope, so guard() resolves the
    // anonymous demo principal (org_demo) exactly as in the other route suites.
    expect(body.data!.organizationId).toBe(DEMO);
    expect(body.data!.invoices.map((i) => i.number)).toEqual(["INV-D-001"]);
    expect(body.data!.paymentCollection.enabled).toBe(false);
    // Never another clinic's billing data.
    expect(JSON.stringify(body)).not.toContain("INV-A-002");
    expect(JSON.stringify(body)).not.toContain("INV-B-001");
  });
});
