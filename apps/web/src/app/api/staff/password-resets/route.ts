import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { issuePasswordReset, AccountSecurityError } from "@/lib/account-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/staff/password-resets — issue a one-time password reset for a
 * user in the caller's organisation. Capability: admin; only an owner may
 * reset an owner account. Body: { email }. The raw token is returned ONCE for
 * out-of-band delivery and is never logged or stored.
 */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;

  let body: { email?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  try {
    const result = await issuePasswordReset(gate, { email: body?.email });
    return ok({ reset: result.reset, token: result.token });
  } catch (e) {
    if (e instanceof AccountSecurityError) return fail(e.message, e.status);
    return fail("Could not issue the password reset", 500);
  }
}
