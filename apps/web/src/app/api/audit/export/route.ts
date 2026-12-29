import { guardWith, isRefusal } from "@/lib/auth-gate";
import { audit, fail } from "@/lib/api-helpers";
import {
  AuditQueryError,
  exportAuditEvents,
  MAX_AUDIT_EXPORT_LIMIT,
  parseAuditQuery,
} from "@/lib/audit-query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/audit/export?limit=&action= — admin-only JSON export for the
 * caller's organisation. The response is an attachment with `no-store`; it is
 * the same org-scoped view as /api/audit, with a higher row ceiling and an
 * honest `truncated` flag.
 */
export async function GET(req: Request) {
  const principal = await guardWith("admin");
  if (isRefusal(principal)) return principal;
  try {
    const query = parseAuditQuery(
      new URL(req.url).searchParams,
      MAX_AUDIT_EXPORT_LIMIT,
      MAX_AUDIT_EXPORT_LIMIT,
    );
    const data = await exportAuditEvents(principal, {
      limit: query.limit,
      action: query.action,
    });
    await audit(
      "audit.exported",
      {
        limit: query.limit,
        actionFilter: query.action,
        count: data.count,
        truncated: data.truncated,
      },
      { organizationId: principal.organizationId, actorId: principal.userId },
    );
    const safeOrg = principal.organizationId.replace(/[^A-Za-z0-9_-]/g, "_");
    return new Response(JSON.stringify({ ok: true, data }, null, 2), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="audit-${safeOrg}.json"`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof AuditQueryError) return fail(e.message, e.status);
    return fail("audit export unavailable", 503);
  }
}
