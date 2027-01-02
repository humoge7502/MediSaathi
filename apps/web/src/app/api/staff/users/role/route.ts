import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { changeStaffRole, StaffManagementError } from "@/lib/staff-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/staff/users/role — change a colleague's role.
 * Body: { userId, role }. Capability: admin; only an owner may manage owner
 * accounts; self role changes and removing the last active owner are refused.
 */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  let body: { userId?: unknown; role?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    return ok({
      member: await changeStaffRole(gate, { userId: input.userId, role: input.role }),
    });
  } catch (e) {
    if (e instanceof StaffManagementError) return fail(e.message, e.status);
    return fail("Could not update the staff role", 500);
  }
}
