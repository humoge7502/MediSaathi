import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { revokeStaffInvitation, StaffInvitationError } from "@/lib/staff-invitation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/staff/invitations/revoke — revoke a pending invitation.
 * Capability: admin. Body: { invitationId }. An id from another organisation
 * answers 404; an accepted invitation is a 409.
 */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;

  let body: { invitationId?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const invitation = await revokeStaffInvitation(gate, input.invitationId);
    return ok({ invitation });
  } catch (e) {
    if (e instanceof StaffInvitationError) return fail(e.message, e.status);
    return fail("Could not revoke the invitation", 500);
  }
}
