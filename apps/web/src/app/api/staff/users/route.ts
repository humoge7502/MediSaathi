import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { listOrgStaff, StaffManagementError } from "@/lib/staff-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/staff/users — staff directory of the caller's organisation.
 * Capability: admin. Returns id/email/role/disabledAt/isSelf only; never a
 * password hash or session/reset token. `canManage` is false on the anonymous
 * demo/dev-open principal (mutations require an authenticated actor).
 */
export async function GET() {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  try {
    return ok({
      staff: await listOrgStaff(gate),
      canManage: gate.authenticated && gate.userId !== null,
    });
  } catch (e) {
    if (e instanceof StaffManagementError) return fail(e.message, e.status);
    return fail("Could not load staff", 500);
  }
}
