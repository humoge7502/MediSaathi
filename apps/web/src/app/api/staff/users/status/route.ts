import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { setStaffDisabled, StaffManagementError } from "@/lib/staff-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/staff/users/status — deactivate or reactivate a colleague.
 * Body: { userId, disabled }. Capability: admin; deactivation revokes every
 * session and outstanding reset token; self-deactivation and last-owner
 * deactivation are refused; only an owner may manage an owner account.
 */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  let body: { userId?: unknown; disabled?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    return ok({
      member: await setStaffDisabled(gate, { userId: input.userId, disabled: input.disabled }),
    });
  } catch (e) {
    if (e instanceof StaffManagementError) return fail(e.message, e.status);
    return fail("Could not update the staff account", 500);
  }
}
