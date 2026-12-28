import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { acceptPasswordReset, AccountSecurityError } from "@/lib/account-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/reset-password — public by necessity: the single-use,
 * expiring reset token is the credential (the user is locked out). Body:
 * { token, password }. Does not create a session; the user signs in with the
 * new password. Same-origin mutation check and the proxy limiter still apply.
 */
export async function POST(req: Request) {
  let body: { token?: unknown; password?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  try {
    await acceptPasswordReset({ token: body?.token, password: body?.password });
    return ok({ reset: true });
  } catch (e) {
    if (e instanceof AccountSecurityError) return fail(e.message, e.status);
    return fail("Could not reset the password", 500);
  }
}
