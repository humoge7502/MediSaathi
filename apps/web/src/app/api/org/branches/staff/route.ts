import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { assignStaffToBranch, OrgBranchError } from "@/lib/org-branches";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/org/branches/staff — set or clear a staff member's branch (admin).
 * Body: { userId, branchId | null }. Both ids must belong to the caller's
 * organisation; foreign or missing ids are a single 404.
 */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  let body: { userId?: unknown; branchId?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    return ok({
      assignment: await assignStaffToBranch(gate, {
        userId: input.userId,
        branchId: input.branchId,
      }),
    });
  } catch (e) {
    if (e instanceof OrgBranchError) return fail(e.message, e.status);
    return fail("Could not assign the staff member's branch", 500);
  }
}
