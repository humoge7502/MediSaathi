import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { listAiFailures } from "@/lib/ai/failure-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/ai/failures?limit= — admin-only view of the privacy-safe AI failure
 * log for the caller's organisation. The stored schema has no content columns;
 * this route simply exposes the sanitized view newest-first.
 */
export async function GET(req: Request) {
  const principal = await guardWith("admin");
  if (isRefusal(principal)) return principal;

  const raw = new URL(req.url).searchParams.get("limit");
  const n = raw === null || raw === "" ? 50 : Number(raw);
  const limit = Number.isSafeInteger(n) ? Math.min(200, Math.max(1, n)) : 50;
  try {
    const failures = await listAiFailures(principal.organizationId, limit);
    return ok({ failures, count: failures.length, limit });
  } catch {
    return fail("AI failure log unavailable", 503);
  }
}
