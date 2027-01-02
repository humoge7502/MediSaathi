/**
 * Self-service active-session management (threat model T5).
 *
 * The signed-in user can see their own live sessions (timestamps only, never a
 * token hash or raw token) and revoke another session or all other sessions.
 * The current session stays alive through this API; ending it is the existing
 * Sign out route. Current principals are only honoured when the raw cookie
 * resolves to a live session for the same user, so an injected/demo principal
 * cannot enumerate or revoke another account's sessions.
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { hashToken, SESSION_IDLE_MS, type Principal } from "@/lib/session";

export interface OwnSessionSummary {
  id: string;
  current: boolean;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

export class SessionManagementError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "SessionManagementError";
    this.status = status;
  }
}

function requireAuthenticated(principal: Principal): string {
  if (!principal.authenticated || !principal.userId) {
    throw new SessionManagementError("Authentication required for this action", 401);
  }
  return principal.userId;
}

async function resolveCurrent(
  principal: Principal,
  rawToken: string | null,
): Promise<{ userId: string; sessionId: string }> {
  const userId = requireAuthenticated(principal);
  if (typeof rawToken !== "string" || rawToken.length === 0) {
    throw new SessionManagementError("Authentication required for this action", 401);
  }
  const now = new Date();
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: {
      id: true,
      userId: true,
      revokedAt: true,
      expiresAt: true,
      lastSeenAt: true,
      user: { select: { disabledAt: true } },
    },
  });
  if (
    !session ||
    session.userId !== userId ||
    session.user.disabledAt ||
    session.revokedAt ||
    session.expiresAt <= now ||
    now.getTime() - session.lastSeenAt.getTime() > SESSION_IDLE_MS
  ) {
    throw new SessionManagementError("Authentication required for this action", 401);
  }
  return { userId, sessionId: session.id };
}

function activeCutoff(now: Date): Date {
  return new Date(now.getTime() - SESSION_IDLE_MS);
}

/** The caller's live sessions, newest activity first; the current one is marked. */
export async function listOwnSessions(
  principal: Principal,
  rawToken: string | null,
): Promise<OwnSessionSummary[]> {
  const current = await resolveCurrent(principal, rawToken);
  const now = new Date();
  const rows = await db.session.findMany({
    where: {
      userId: current.userId,
      revokedAt: null,
      expiresAt: { gt: now },
      lastSeenAt: { gte: activeCutoff(now) },
    },
    select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true },
    orderBy: [{ lastSeenAt: "desc" }, { id: "desc" }],
    take: 100,
  });
  return rows.map((row) => ({
    id: row.id,
    current: row.id === current.sessionId,
    createdAt: row.createdAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  }));
}

/** Revoke one other session owned by the caller. The current session is kept. */
export async function revokeOwnSession(
  principal: Principal,
  rawToken: string | null,
  sessionId: unknown,
): Promise<number> {
  const current = await resolveCurrent(principal, rawToken);
  if (typeof sessionId !== "string" || sessionId.length === 0 || sessionId.length > 64) {
    throw new SessionManagementError("sessionId is required", 400);
  }
  const target = await db.session.findFirst({
    where: { id: sessionId, userId: current.userId, revokedAt: null },
    select: { id: true },
  });
  if (!target) throw new SessionManagementError("Session not found", 404);
  if (target.id === current.sessionId) {
    throw new SessionManagementError("Use sign out to end the current session", 409);
  }
  const now = new Date();
  const updated = await db.session.updateMany({
    where: { id: target.id, userId: current.userId, revokedAt: null },
    data: { revokedAt: now },
  });
  if (updated.count === 0) throw new SessionManagementError("Session not found", 404);
  await audit(
    "account.session_revoked",
    { sessionId: target.id },
    { organizationId: principal.organizationId, actorId: current.userId },
  );
  return updated.count;
}

/** Revoke every other live session of the caller, keeping the current session. */
export async function revokeOtherSessions(
  principal: Principal,
  rawToken: string | null,
): Promise<number> {
  const current = await resolveCurrent(principal, rawToken);
  const now = new Date();
  const updated = await db.session.updateMany({
    where: {
      userId: current.userId,
      id: { not: current.sessionId },
      revokedAt: null,
      expiresAt: { gt: now },
      lastSeenAt: { gte: activeCutoff(now) },
    },
    data: { revokedAt: now },
  });
  await audit(
    "account.other_sessions_revoked",
    { count: updated.count },
    { organizationId: principal.organizationId, actorId: current.userId },
  );
  return updated.count;
}
