import { cookies } from "next/headers";
import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { changePassword, AccountSecurityError } from "@/lib/account-security";
import { SESSION_COOKIE } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/account/password — change the signed-in user's password.
 * Body: { currentPassword, newPassword }. Requires a live authenticated
 * session; every session (including this one) is revoked on success and the
 * session cookie is cleared, so the user signs in again with the new password.
 */
export async function POST(req: Request) {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;

  let body: { currentPassword?: unknown; newPassword?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  try {
    await changePassword(gate, {
      currentPassword: body?.currentPassword,
      newPassword: body?.newPassword,
    });
    const jar = await cookies();
    jar.delete(SESSION_COOKIE);
    return ok({ changed: true, signedOut: true });
  } catch (e) {
    if (e instanceof AccountSecurityError) return fail(e.message, e.status);
    return fail("Could not change the password", 500);
  }
}
