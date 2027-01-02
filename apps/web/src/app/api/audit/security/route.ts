import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { SecurityDigestError, securityDigest } from "@/lib/security-digest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/audit/security?days=7 — admin-only security digest for the caller's
 * organisation: counts by security action, failed-login volume by email and
 * the most recent security events (P3-19).
 */
export async function GET(req: Request) {
  const principal = await guardWith("admin");
  if (isRefusal(principal)) return principal;
  try {
    const days = new URL(req.url).searchParams.get("days");
    const digest = await securityDigest(principal, { days });
    return ok({ digest });
  } catch (e) {
    if (e instanceof SecurityDigestError) return fail(e.message, e.status);
    return fail("security digest unavailable", 503);
  }
}
