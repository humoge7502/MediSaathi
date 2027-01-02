import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import {
  AuditQueryError,
  listAuditEvents,
  parseAuditQuery,
} from "@/lib/audit-query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/audit?limit=&action= — recent audit events for the caller's
 * organisation. ADMIN ONLY and always org-scoped from the principal. Metadata
 * is returned as JSON (or `meta: null, metaUnreadable: true` for a corrupt row).
 */
export async function GET(req: Request) {
  const principal = await guardWith("admin");
  if (isRefusal(principal)) return principal;
  try {
    const query = parseAuditQuery(new URL(req.url).searchParams);
    const events = await listAuditEvents(principal, { limit: query.limit, action: query.action });
    return ok({ events, count: events.length, limit: query.limit });
  } catch (e) {
    if (e instanceof AuditQueryError) return fail(e.message, e.status);
    return fail("audit log unavailable", 503);
  }
}
