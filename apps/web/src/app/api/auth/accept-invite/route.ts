import { cookies } from "next/headers";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { acceptStaffInvitation, StaffInvitationError } from "@/lib/staff-invitation";
import { SESSION_ABSOLUTE_MS, SESSION_COOKIE } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/accept-invite — accept a staff invitation { token, password }.
 *
 * PUBLIC BY NECESSITY: the token is the credential (the invitee has no account
 * yet). The path sits under /api/auth/ (the auth-gate allowlist) and the proxy's
 * same-origin mutation check still guards it; the token is single-use, expiring
 * and never stored in raw form. On success the account is created in the
 * inviting organisation with the invited role and a session cookie is set — the
 * same HttpOnly/SameSite=Lax cookie the login route sets.
 */
export async function POST(req: Request) {
  let body: { token?: unknown; password?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const result = await acceptStaffInvitation({ token: input.token, password: input.password });
    const jar = await cookies();
    jar.set(SESSION_COOKIE, result.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Math.floor(SESSION_ABSOLUTE_MS / 1000),
    });
    // Never echo the password; token here is the RAW session cookie.
    return ok({
      user: result.user,
      organizationId: result.organizationId,
      expiresAt: result.expiresAt,
    });
  } catch (e) {
    if (e instanceof StaffInvitationError) return fail(e.message, e.status);
    return fail("Could not accept the invitation", 500);
  }
}
