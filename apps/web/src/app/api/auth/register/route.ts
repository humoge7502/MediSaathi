import { cookies } from "next/headers";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { OrgOnboardingError, registerOrganisation } from "@/lib/org-onboarding";
import { SESSION_ABSOLUTE_MS, SESSION_COOKIE } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/register — create an organisation and its first owner.
 * Body: { organizationName, email, password }.
 *
 * PUBLIC BY NECESSITY: the caller has no account yet, so the route sits under
 * the `/api/auth/` allowlist. The proxy's same-origin mutation check and its
 * dedicated register rate bucket still guard it. On success a session cookie is
 * set the same way login does, and the response never echoes the password.
 */
export async function POST(req: Request) {
  let body: { organizationName?: unknown; email?: unknown; password?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const result = await registerOrganisation({
      organizationName: input.organizationName,
      email: input.email,
      password: input.password,
    });
    const jar = await cookies();
    jar.set(SESSION_COOKIE, result.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Math.floor(SESSION_ABSOLUTE_MS / 1000),
    });
    return ok({
      user: result.user,
      organizationId: result.organizationId,
      expiresAt: result.expiresAt,
    });
  } catch (e) {
    if (e instanceof OrgOnboardingError) return fail(e.message, e.status);
    return fail("Could not create the organisation", 500);
  }
}
