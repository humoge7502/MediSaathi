import { cookies } from "next/headers";
import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { listOwnSessions, SessionManagementError } from "@/lib/session-management";
import { SESSION_COOKIE } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function sessionToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

/**
 * GET /api/account/sessions — the caller's live sessions.
 * Capability: read; the service requires a real authenticated principal and
 * verifies that the raw cookie resolves to a live session for the same user.
 * Only id/current/createdAt/lastSeenAt/expiresAt are returned — never a token
 * hash or raw token.
 */
export async function GET() {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;
  try {
    return ok({ sessions: await listOwnSessions(gate, await sessionToken()) });
  } catch (e) {
    if (e instanceof SessionManagementError) return fail(e.message, e.status);
    return fail("Could not load active sessions", 500);
  }
}
