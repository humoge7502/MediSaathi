import { cookies } from "next/headers";
import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { revokeOtherSessions, revokeOwnSession, SessionManagementError } from "@/lib/session-management";
import { SESSION_COOKIE } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function sessionToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

/**
 * POST /api/account/sessions/revoke — revoke one other session
 * `{ sessionId }` or every other live session `{ allOthers: true }`. The
 * current session is kept alive; ending it is the existing Sign out route.
 * Capability: read + a live authenticated session owned by the same user.
 */
export async function POST(req: Request) {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;
  let body: { sessionId?: unknown; allOthers?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const token = await sessionToken();
    if (input.allOthers === true) {
      return ok({ revoked: await revokeOtherSessions(gate, token) });
    }
    if (input.sessionId !== undefined) {
      return ok({ revoked: await revokeOwnSession(gate, token, input.sessionId) });
    }
    return fail("Provide sessionId or allOthers", 400);
  } catch (e) {
    if (e instanceof SessionManagementError) return fail(e.message, e.status);
    return fail("Could not revoke the session", 500);
  }
}
