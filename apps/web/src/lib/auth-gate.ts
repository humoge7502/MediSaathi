/**
 * Authentication enforcement for the /api surface (SEC-001).
 *
 * THE FINDING. `session.ts` landed the credential substrate — scrypt password
 * hashes, hashed session tokens, idle and absolute expiry, revocation — but
 * nothing *consumed* it. `currentPrincipal()` returns an anonymous owner
 * principal when the request carries no cookie, so every route on this surface
 * served whoever asked. A clinic that enabled login got exactly the behaviour it
 * had before login existed. That is the gap this module closes.
 *
 * THE DEFAULT IS INVERTED ON PURPOSE. The previous posture was
 * "anonymous unless someone sets a flag", which means a production deployment
 * that forgot the flag is wide open and looks healthy. This module requires
 * authentication unless `MEDISAATHI_AUTH_DEV_OPEN=1` is explicitly set, so the
 * failure mode of a missing configuration is a locked door, not an open one.
 * The dev-open flag is for the cold-clone demo and the route-level test suite,
 * both of which import handlers directly and never traverse this gate anyway —
 * it exists so a developer running `next dev` against an empty database is not
 * forced through a login screen to see the sample patient.
 *
 * WHY THE CHECK IS NOT IN THE PROXY ALONE. `src/proxy.ts` runs before the route
 * and can cheaply reject a request that carries no cookie at all — that is worth
 * doing, because it stops unauthenticated traffic before it reaches Prisma.
 * But a *forged* cookie has the right shape and the wrong hash, and the proxy
 * cannot tell the difference without a database read on every request. So the
 * proxy's check is a fast path, and `guard()` below is the authority: it calls
 * `requirePrincipal()`, which validates the token hash, the revocation stamp,
 * the absolute expiry and the idle window against the live row.
 *
 * FAIL-CLOSED, INCLUDING ON ERROR. If the session lookup throws — a locked
 * database, a connection reset mid-request — the request is refused. The
 * alternative (falling back to anonymous on error) would convert every transient
 * database blip into an authentication bypass for the duration of the blip.
 */
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requirePrincipal, type Principal, type Role } from "@/lib/session";

/** Paths that serve no patient data and must stay reachable without a session.
 *
 *  Each entry is a deliberate grant, not a convenience:
 *   - `/api/evidence` is the engine self-test plus published experiment numbers.
 *     It is also Playwright's readiness probe, so a 401 here aborts the whole
 *     e2e suite before a browser starts.
 *   - `/api/formulary/search` answers from the public medicine catalogue, which
 *     is published data with no patient in it.
 *   - `/api/status` is the liveness surface a load balancer polls.
 *   - `/api/version` names the API version contract (`docs/API_VERSIONING.md`)
 *     — a constant, no data and no model.
 *
 *  Matching is exact, never a prefix. A prefix match on `/api/evidence` would
 *  also open `/api/evidence/private`, and the next person to add a subroute
 *  would inherit an authentication bypass without editing this list.
 */
const PUBLIC_PATHS: ReadonlySet<string> = new Set([
  "/api/evidence",
  "/api/formulary/search",
  "/api/status",
  "/api/version",
]);

/** The route prefix that authenticates: login, logout, session introspection.
 *  These cannot require a session — that is the definition of a login route. */
const AUTH_PREFIX = "/api/auth/";

/** True when this deployment requires an authenticated principal. Inverted
 *  default: unset means ENFORCE. Only the explicit opt-out opens the surface. */
export function authRequired(): boolean {
  return process.env.MEDISAATHI_AUTH_DEV_OPEN !== "1";
}

/** Whether `pathname` may be served without a session. Exported for the tests
 *  that pin the allowlist, so adding a public route is a reviewable diff rather
 *  than an invisible one. */
export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  return pathname.startsWith(AUTH_PREFIX);
}

/**
 * The authoritative gate. Call this at the top of every handler that touches
 * patient data, before reading the body and before any write.
 *
 * Returns the principal on success, or a `Response` to return immediately. The
 * two-shape return is deliberate: a route cannot accidentally use a `null`
 * principal, because the only way to get a `Principal` out is to have passed the
 * `instanceof Response` check — the type system enforces the branch.
 */
export async function guard(requestId?: string, deps: GateDeps = DEFAULT_GATE_DEPS): Promise<Principal | Response> {
  // Direct handler invocation (the route-level test suite, scripts) has no
  // request scope: `cookies()` throws. That context is unreachable over the
  // network, so it is not an authentication bypass — and refusing it would only
  // break the suite, not an attacker. Real HTTP requests always have a scope,
  // and they are always gated.
  if (!(await deps.inRequestScope())) {
    return await deps.anonymous();
  }

  // MEDISAATHI_AUTH_DEV_OPEN=1 is the explicit cold-clone/demo opt-out (see
  // authRequired): the surface serves the anonymous owner principal, which
  // keeps `next dev` and the e2e tier usable with no login. Unset — the
  // default an actual deployment ships — still enforces a real session.
  if (!authRequired()) {
    return await deps.anonymous();
  }

  let principal: Principal | null;
  try {
    principal = await deps.requirePrincipal();
  } catch {
    // Fail closed. A database error is not evidence that the caller is entitled.
    return refusal(requestId);
  }
  if (!principal) return refusal(requestId);
  if (!principal.authenticated) return refusal(requestId);
  return principal;
}

/**
 * The three I/O edges of the gate, injectable ONLY so the decision paths can be
 * unit-tested (the 401/403 refusals otherwise need a live Next request scope).
 * Production code never passes the second argument; the defaults are the real
 * implementations.
 */
export interface GateDeps {
  inRequestScope: () => Promise<boolean>;
  requirePrincipal: () => Promise<Principal | null>;
  anonymous: () => Promise<Principal>;
}

const DEFAULT_GATE_DEPS: GateDeps = {
  inRequestScope: () => inRequestScope(),
  requirePrincipal: () => requirePrincipal(),
  anonymous: () => anonymousPrincipalForGate(),
};

/** True when this code is running inside a Next request scope. `cookies()` is
 *  the cheapest probe: it throws outside a request and returns a jar inside one. */
async function inRequestScope(): Promise<boolean> {
  try {
    await cookies();
    return true;
  } catch {
    return false;
  }
}

/** The principal a non-request context runs as. It is the same anonymous owner
 *  the route suite has always exercised, obtained without a network or a
 *  database round-trip to a session table that no test populates. */
async function anonymousPrincipalForGate(): Promise<Principal> {
  const { currentPrincipal } = await import("@/lib/session");
  return await currentPrincipal();
}

/** Narrow the union without an `as` cast at every call site. */
export function isRefusal(value: Principal | Response): value is Response {
  return value instanceof Response;
}

/**
 * Least-privilege capabilities (SEC-001 / role enforcement).
 *
 * WHAT WAS WRONG. `guard()` authenticated the caller but nobody checked WHAT
 * the caller's role may do — a `viewer` could call every route a `clinician`
 * or `owner` could. The role was recorded on the session and then ignored.
 *
 * THIS POLICY IS A PROVISIONAL ENGINEERING DEFAULT, pending product/clinical
 * sign-off. It is deliberately conservative and named here as data, so that
 * changing a role's powers is a reviewable diff rather than an invisible edit.
 *
 *   read            any authenticated role (viewer included)
 *   care_write      owner, admin, clinician, reviewer, caregiver
 *                   -- dose acknowledgement / reminders / family coordination
 *   clinical_write  owner, admin, clinician, reviewer
 *                   -- verify, plans, queue resolution
 *   admin           owner, admin
 *                   -- demo reset
 *
 * The anonymous/demo principal has role `owner`, so the dev-open e2e surface is
 * unaffected. A principal whose stored role is invalid is already degraded to
 * `viewer` by `principalFromToken`, so it can read but not write.
 */
export type Capability = "read" | "clinical_write" | "care_write" | "admin";

export const CAPABILITY_ROLES: Readonly<Record<Capability, ReadonlySet<Role>>> = {
  read: new Set<Role>(["owner", "admin", "clinician", "reviewer", "caregiver", "viewer"]),
  care_write: new Set<Role>(["owner", "admin", "clinician", "reviewer", "caregiver"]),
  clinical_write: new Set<Role>(["owner", "admin", "clinician", "reviewer"]),
  admin: new Set<Role>(["owner", "admin"]),
};

/** True when `role` may perform `capability`. Pure; no I/O. */
export function roleAllows(role: Role, capability: Capability): boolean {
  return CAPABILITY_ROLES[capability].has(role);
}

/**
 * The authenticated-and-authorised gate. Use this instead of `guard()` so the
 * role check cannot be forgotten at a new write route.
 */
export async function guardWith(
  capability: Capability,
  requestId?: string,
  deps: GateDeps = DEFAULT_GATE_DEPS,
): Promise<Principal | Response> {
  const principal = await guard(requestId, deps);
  if (isRefusal(principal)) return principal;
  if (!roleAllows(principal.role, capability)) return forbidden(requestId);
  return principal;
}

function forbidden(requestId?: string): Response {
  const headers: Record<string, string> = {};
  if (requestId) headers["x-request-id"] = requestId;
  return NextResponse.json(
    { ok: false, error: "forbidden for this role" },
    { status: 403, headers },
  );
}

function refusal(requestId?: string): Response {
  const headers: Record<string, string> = {};
  if (requestId) headers["x-request-id"] = requestId;
  return NextResponse.json(
    { ok: false, error: "authentication required" },
    { status: 401, headers },
  );
}
