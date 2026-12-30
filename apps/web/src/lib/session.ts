/**
 * The principal and the tenancy resolver (SEC-001, SEC-002).
 *
 * WHAT WAS WRONG. `api-helpers.ts` used to answer the question "whose data is
 * this?" with `db.patient.findFirst()` — an unordered read of whatever patient
 * row happened to come back first. Every route in the app resolved the same
 * identity, so a second clinic on one instance saw the first clinic's patients
 * and there was no configuration that prevented it. The scope check that landed
 * in SEC-003 stopped a caller writing rows that were not the served patient's,
 * but it could not say *who the caller was*, because there was nobody to say.
 *
 * WHAT THIS MODULE DOES. It makes the identity a value (`Principal`) and the
 * tenant a predicate (`scopeFor`). Three properties matter and each is enforced
 * by the type, not by discipline:
 *
 *   1. `scopeFor` takes a REQUIRED `Principal`. An optional org argument would
 *      let every existing call site keep compiling while silently serving
 *      tenant 1 — a cross-tenant read with no build error. The arity break is
 *      the safety property.
 *   2. A principal always names an organization. A patient row always names an
 *      organization. The only way a query reaches a patient is through
 *      `scopeFor`, so a query that has not named an org is a query that does not
 *      compile.
 *   3. Unauthenticated is still a valid principal state, but it is now a *named*
 *      one (`ANONYMOUS`) rather than an absence. That is what makes the
 *      `MEDISAATHI_AUTH_REQUIRED` switch a one-line change later instead of a
 *      refactor: every route already asks this module, so the module decides.
 *
 * WHY NO HOSTED IDENTITY PROVIDER. The register's constraint is absolute: the
 * deterministic safety plane must remain reachable with no network dependency,
 * because an identity outage must never stop a pharmacist verifying a
 * prescription. A session table in the same SQLite file the safety plane already
 * opens satisfies that; an IdP with a network round-trip does not.
 *
 * WHAT IS DELIBERATELY NOT HERE YET. The 401. `currentPrincipal()` returns
 * `ANONYMOUS` when there is no cookie and `MEDISAATHI_AUTH_REQUIRED` is unset, and
 * every route that calls it today keeps its current status codes. That is not
 * laziness — it is the ordering the register's own acceptance criteria force:
 * Playwright's readiness probe is `GET /api/evidence` (a 401 there aborts the
 * whole e2e suite before a browser starts), and `tests/limits.test.ts` pins the
 * 413/400/404 contract of the write path, which a first-statement gate collapses
 * into 401. `requirePrincipal()` exists so the gate is a per-route edit once a
 * login route ships and the probe is moved off an authenticated path.
 */
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ROLES, isRole, type Role } from "@/lib/roles";

// Re-exported so the long-standing imports from "@/lib/session" keep working;
// the vocabulary itself lives in the client-safe @/lib/roles module.
export { ROLES, isRole };
export type { Role };

/** The cookie name. Prefixed so it cannot collide with a framework cookie. */
export const SESSION_COOKIE = "medisaathi_session";
/** The selected-patient cookie for multi-patient organisations. It is not an
 *  authentication credential: every use re-verifies the patient belongs to the
 *  authenticated principal's organisation. */
export const ACTIVE_PATIENT_COOKIE = "medisaathi_patient";
/** Roles allowed to switch the active patient. Kept conservative until
 *  per-patient assignment exists; viewer/caregiver accounts keep the legacy
 *  first-patient scope. This mirrors the clinical_write capability set. */
const PATIENT_SELECTION_ROLES: ReadonlySet<Role> = new Set<Role>([
  "owner",
  "admin",
  "clinician",
  "reviewer",
]);

export interface Principal {
  organizationId: string;
  /** null when no session has been established (no User table row yet, or the
   *  request carried no valid cookie). Kept nullable on purpose: the demo
   *  bootstrap and the test harness legitimately have no user, and inventing one
   *  would put a false actor into an integrity-critical audit log. */
  userId: string | null;
  role: Role;
  /** True when this principal came from a validated session row. Routes that
   *  must not serve anonymous traffic check this rather than re-reading the
   *  cookie. */
  authenticated: boolean;
}

/** The sentinel organisation every fresh install starts with. `db-push` creates
 *  the row so `Patient.organizationId`'s default satisfies its foreign key on an
 *  already-populated database. */
export const DEFAULT_ORGANIZATION_ID = "org_demo";

/** Idle cap and absolute cap for a session, in milliseconds. */
export const SESSION_IDLE_MS = 8 * 60 * 60 * 1000; // 8 hours
export const SESSION_ABSOLUTE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/** SHA-256 of the raw cookie value, hex. The database stores only this, so a
 *  database read cannot mint a working cookie. */
export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/** Mint a new opaque token. 32 bytes, base64url — no padding, cookie-safe. */
export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * Resolve or create the single organisation a fresh install serves.
 *
 * Idempotent and race-tolerant: two concurrent first requests both call this,
 * and `upsert` on the fixed id means the second is a no-op rather than a
 * duplicate clinic. Called by `currentPrincipal()` when it needs an org and by
 * `scripts/db-push.mjs` at schema-apply time.
 */
export async function ensureDefaultOrganization(id: string = DEFAULT_ORGANIZATION_ID) {
  return await db.organization.upsert({
    where: { id },
    update: {},
    create: { id, name: "Demo clinic" },
  });
}

/**
 * The principal for this request.
 *
 * Order of resolution:
 *   1. A session cookie that names a live, unrevoked, unexpired row → that user's
 *      org, id and role. Idle and absolute caps are both checked; a successful
 *      lookup bumps `lastSeenAt` so activity extends the idle window.
 *   2. No usable cookie → the single organisation as an anonymous owner, which is
 *      exactly today's posture made explicit. This is what keeps the cold-clone
 *      demo working with no login.
 *
 * `cookies()` throws outside a request scope (a bare `bun test` importing a
 * handler directly, a script). That is expected and handled: the fallthrough is
 * the anonymous principal, which is the correct answer for a context with no
 * request.
 */
export async function currentPrincipal(): Promise<Principal> {
  const token = await readSessionCookie();
  if (token) {
    const principal = await principalFromToken(token);
    if (principal) return principal;
  }
  return await anonymousPrincipal();
}

/**
 * Like `currentPrincipal`, but null instead of anonymous.
 *
 * Use this where serving anonymous traffic would be a defect rather than a
 * default — for example a route that must not run its work without a real user
 * once `MEDISAATHI_AUTH_REQUIRED` is switched on. Routes that keep working today
 * should call `currentPrincipal` so behaviour is unchanged until the gate is
 * intentionally closed.
 */
export async function requirePrincipal(): Promise<Principal | null> {
  const token = await readSessionCookie();
  if (token) {
    const principal = await principalFromToken(token);
    if (principal) return principal;
  }
  return null;
}

async function readSessionCookie(): Promise<string | null> {
  try {
    const jar = await cookies();
    return jar.get(SESSION_COOKIE)?.value ?? null;
  } catch {
    // Outside a request scope. Not an error: it is the bare-invocation path the
    // test suite uses, and it must resolve to anonymous, not to a crash.
    return null;
  }
}

async function readActivePatientId(): Promise<string | null> {
  try {
    const jar = await cookies();
    return jar.get(ACTIVE_PATIENT_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

/** Exported for the session-expiry/revocation tests (tests/session.test.ts):
 *  it is the one place that decides whether a raw token is a live session.
 *  Not a public API — callers outside this module should use `requirePrincipal`. */
export async function principalFromToken(token: string): Promise<Principal | null> {
  const now = new Date();
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;
  if (session.revokedAt) return null;
  // Defense in depth beside explicit session revocation on deactivation: even
  // a session row created or left live for a disabled account is not a
  // credential. Do not slide its idle window.
  if (session.user.disabledAt) return null;
  if (session.expiresAt <= now) return null;
  if (now.getTime() - session.lastSeenAt.getTime() > SESSION_IDLE_MS) return null;

  // Slide the idle window. Failure here must not deny a valid session — the
  // write is bookkeeping, not authority — so it is swallowed on purpose and the
  // absolute cap still bounds the session's life.
  try {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: now } });
  } catch {
    /* bookkeeping only */
  }

  return {
    organizationId: session.user.organizationId,
    userId: session.user.id,
    role: isRole(session.user.role) ? session.user.role : "viewer",
    authenticated: true,
  };
}

async function anonymousPrincipal(): Promise<Principal> {
  const org = await ensureDefaultOrganization();
  return {
    organizationId: org.id,
    userId: null,
    role: "owner",
    authenticated: false,
  };
}

/**
 * THE tenant resolver. Replaces `scopePatient()`.
 *
 * Returns the patient this principal's organisation serves — or null when the
 * org has none. The `organizationId` filter is the entire isolation primitive:
 * a cross-tenant id cannot be reached through this function because the caller
 * never supplies a patient id here at all.
 *
 * `orderBy: createdAt asc` keeps the demo deterministic on a fresh install (the
 * patient `ensureScopePatient` mints is the only one), and on a multi-patient
 * org it is a stable tiebreak rather than the unordered read the old helper did.
 *
 * The projection is the patient's own non-clinical-identity columns, not just
 * `id`. Callers already render `name` (the family notification text in
 * doses/action) and `contexts` (the family feed) — and every one of them used to
 * get those from the full row this replaces. Narrowing to `id` alone would push
 * each caller into a second query, which is both slower and a fresh chance to
 * write that second query without the org filter. One read, one predicate.
 */
export async function scopeFor(
  principal: Principal,
): Promise<{
  id: string;
  organizationId: string;
  name: string;
  contexts: string;
  ageYears: number | null;
  sex: string | null;
} | null> {
  const selected = PATIENT_SELECTION_ROLES.has(principal.role)
    ? await readActivePatientId()
    : null;
  if (selected) {
    const patient = await db.patient.findFirst({
      where: { id: selected, organizationId: principal.organizationId },
      select: { id: true, organizationId: true, name: true, contexts: true, ageYears: true, sex: true },
    });
    if (patient) return patient;
  }
  return await db.patient.findFirst({
    where: { organizationId: principal.organizationId },
    orderBy: { createdAt: "asc" },
    select: { id: true, organizationId: true, name: true, contexts: true, ageYears: true, sex: true },
  });
}

/**
 * The patient identity a write should attach to, creating the demo identity (and
 * its organisation) on a fresh install.
 *
 * SEC-003 depended on this: `/api/verify` resolves the patient BEFORE it writes,
 * so a verified prescription is never born unclaimed. That property is preserved
 * — it is only the resolution that gained an org filter.
 */
export async function ensureScopePatient(
  principal: Principal,
): Promise<{
  id: string;
  organizationId: string;
  name: string;
  contexts: string;
  ageYears: number | null;
  sex: string | null;
}> {
  const existing = await scopeFor(principal);
  if (existing) return existing;

  // The org must exist before the patient can reference it. `ensureDefaultOrganization`
  // is an upsert, so calling it here is safe even when the caller already did.
  await ensureDefaultOrganization(principal.organizationId);

  return await db.patient.create({
    data: {
      organizationId: principal.organizationId,
      name: "Asha (demo patient)",
      ageYears: 67,
      sex: "female",
      contexts: "heart_failure",
    },
    select: {
      id: true,
      organizationId: true,
      name: true,
      contexts: true,
      ageYears: true,
      sex: true,
    },
  });
}

/** The 401, in the same envelope and with the same `x-request-id` header the
 *  proxy's 403 and 429 use, so a client parses every refusal the same way. */
export function unauthorized(requestId?: string): Response {
  const headers: Record<string, string> = {};
  if (requestId) headers["x-request-id"] = requestId;
  return NextResponse.json({ ok: false, error: "authentication required" }, { status: 401, headers });
}

/**
 * Create a session row for a user and return the RAW token to put in the cookie.
 *
 * The raw token is returned exactly once, here. Nothing persists it: the table
 * holds the hash, so a lost cookie is a re-login, not a password reset.
 */
export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { disabledAt: true } });
  if (!user || user.disabledAt) {
    throw new Error("Cannot create a session for a disabled or missing user");
  }
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_ABSOLUTE_MS);
  await db.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt },
  });
  return { token, expiresAt };
}

/**
 * Revoke every live session for a user, optionally keeping one.
 *
 * Called on logout (keep none) and on password change (keep none — a credential
 * change must invalidate every device, which is the whole point of doing it).
 */
export async function revokeUserSessions(userId: string): Promise<number> {
  const res = await db.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

/** Revoke one session by its raw token. Idempotent. */
export async function revokeSessionByToken(token: string): Promise<boolean> {
  const res = await db.session.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count > 0;
}
