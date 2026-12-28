import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { fail, ok, readJson, bodyError, audit } from "@/lib/api-helpers";
import { verifyPassword } from "@/lib/password";
import {
  SESSION_COOKIE,
  SESSION_ABSOLUTE_MS,
  createSession,
  ensureDefaultOrganization,
} from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/login — the only way to obtain a session (SEC-001).
 *
 * TWO REFUSALS, ONE ANSWER. A wrong password and an unknown email both return
 * the same 401 with the same body and are answered in the same order of work
 * where it is observable. Splitting them ("no such user" vs "wrong password")
 * turns this endpoint into an account-enumeration oracle, and in a healthcare
 * product the existence of a clinician account is itself worth protecting.
 *
 * The verification still runs against a dummy hash when the user is unknown, so
 * a request for a non-existent account costs the same ~100 ms scrypt as a real
 * one. Without that, timing alone separates the two cases.
 */
export async function POST(req: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return fail("Email and password are required", 400);

  const user = await db.user.findUnique({ where: { email } });

  // Constant-work refusal: when there is no row, verify against a syntactically
  // valid hash of a value nobody knows, so the timing shape matches.
  const encoded =
    user?.passwordHash ??
    "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
  const passwordOk = await verifyPassword(password, encoded);

  if (!user || !passwordOk) {
    // T15: make failed authentication visible to security review without ever
    // recording the credential. A failed password check proves no actor, so
    // actorId stays null; organisationId is only the account's org when the
    // account exists. The email is normalized and capped so an attacker cannot
    // stuff an unbounded string into an audit row. Missing-field 400s above are
    // not credential attempts and are not logged here.
    await audit(
      "auth.login_failed",
      { email: email.slice(0, 254), reason: "invalid_credentials" },
      user ? { organizationId: user.organizationId, actorId: null } : { actorId: null },
    );
    return fail("Invalid email or password", 401);
  }

  // A disabled account is refused with the same public 401 as a wrong password
  // (no account-state oracle). The audit row is for administrators, not the
  // caller, and never contains the password or token.
  if (user.disabledAt) {
    await audit(
      "auth.login_failed",
      { email: email.slice(0, 254), reason: "account_disabled" },
      { organizationId: user.organizationId, actorId: null },
    );
    return fail("Invalid email or password", 401);
  }

  // A credential change or an operator action revokes sessions; a revoked user
  // must not be able to log back in and silently re-establish authority.
  await ensureDefaultOrganization(user.organizationId);
  const { token, expiresAt } = await createSession(user.id);

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_ABSOLUTE_MS / 1000),
  });

  // The audit row is written AFTER the session exists so it can name the actor.
  // It records the login, never the credential and never the token.
  await audit("auth.login", { email: user.email }, {
    organizationId: user.organizationId,
    actorId: user.id,
  });

  return ok({
    user: { id: user.id, email: user.email, role: user.role },
    organizationId: user.organizationId,
    expiresAt: expiresAt.toISOString(),
  });
}
