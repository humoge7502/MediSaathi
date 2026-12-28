import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import {
  createStaffInvitation,
  listStaffInvitations,
  StaffInvitationError,
} from "@/lib/staff-invitation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/staff/invitations — invitations of the caller's organisation
 * (newest first). Capability: admin. Never returns the token or its hash.
 */
export async function GET() {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  try {
    return ok({ invitations: await listStaffInvitations(gate) });
  } catch (e) {
    if (e instanceof StaffInvitationError) return fail(e.message, e.status);
    return fail("Could not load invitations", 500);
  }
}

/**
 * POST /api/staff/invitations — create an invitation { email, role }.
 * Capability: admin (only an owner may invite an owner).
 * The response contains the raw `token` ONCE for out-of-band delivery; it is
 * not stored and not logged. There is no email delivery in this build.
 */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;

  let body: { email?: unknown; role?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const result = await createStaffInvitation(gate, { email: input.email, role: input.role });
    return ok({ invitation: result.invitation, token: result.token });
  } catch (e) {
    if (e instanceof StaffInvitationError) return fail(e.message, e.status);
    return fail("Could not create the invitation", 500);
  }
}
