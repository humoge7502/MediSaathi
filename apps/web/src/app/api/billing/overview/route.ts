import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { getBillingOverview } from "@/lib/billing/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/billing/overview — read-only billing summary for the caller's
 * organisation (subscription, plan, usage totals, invoice history, support
 * records, and whether payment collection is enabled).
 *
 * ADMIN ONLY. Billing state is an organisation-administration concern, not a
 * clinical one; the capability policy lives in src/lib/auth-gate.ts. The
 * organisation comes from the authenticated principal, never from the request.
 *
 * READ ONLY. There is no POST/PATCH here: creating plans, changing
 * subscriptions or collecting payments are not exposed by this API (payment
 * collection has no implementation at all — see src/lib/billing/provider.ts).
 */
export async function GET() {
  const principal = await guardWith("admin");
  if (isRefusal(principal)) return principal;

  try {
    return ok(await getBillingOverview(principal.organizationId));
  } catch {
    // Do not echo database detail to the caller; the logs carry the request id.
    return fail("billing overview unavailable", 503);
  }
}
