import { cookies } from "next/headers";
import { ok, audit } from "@/lib/api-helpers";
import {
  SESSION_COOKIE,
  requirePrincipal,
  revokeSessionByToken,
} from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/logout — revoke this device's session and clear the cookie.
 *
 * Revocation is the authority; clearing the cookie is the courtesy. Doing them
 * in the other order would leave a live row behind a browser that no longer has
 * the token — an orphaned session nobody can revoke, which is exactly the state
 * an attacker who copied the cookie wants.
 *
 * Idempotent by construction: a missing or already-revoked token still returns
 * `ok`. A logout that fails loudly on a second click teaches users to distrust
 * the button.
 */
export async function POST() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? null;

  let principal = null;
  try {
    principal = await requirePrincipal();
  } catch {
    /* the revocation below is the part that matters */
  }

  if (token) await revokeSessionByToken(token);
  jar.delete(SESSION_COOKIE);

  await audit("auth.logout", {}, {
    organizationId: principal?.organizationId,
    actorId: principal?.userId ?? null,
  });

  return ok({ signedOut: true });
}
