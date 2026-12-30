import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import {
  AuditQueryError,
  verifyOrganizationAuditChain,
} from "@/lib/audit-query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/audit/verify — verify the caller organisation's audit hash chain.
 * ADMIN ONLY and always scoped to the principal's organisation. The response
 * contains structural findings only (no metadata or patient data).
 */
export async function GET() {
  const principal = await guardWith("admin");
  if (isRefusal(principal)) return principal;
  try {
    const verification = await verifyOrganizationAuditChain(principal);
    return ok(verification);
  } catch (e) {
    if (e instanceof AuditQueryError) return fail(e.message, e.status);
    return fail("audit verification unavailable", 503);
  }
}
