/**
 * Security digest (Phase Three — security monitoring, tracker P3-19).
 *
 * Read-only, admin-only summary of security-relevant audit rows for the
 * caller's organisation over a window: counts by action, failed-login volume by
 * email, and the most recent security events. It reads the same append-only
 * `AuditLog` rows the audit list exposes; nothing here writes or changes state.
 *
 * The allow-list is fixed in code. An action not on it belongs to the ordinary
 * audit list, not to the security view.
 */
import { db } from "@/lib/db";
import { roleAllows } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export class SecurityDigestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "SecurityDigestError";
    this.status = status;
  }
}

export const SECURITY_ACTIONS = [
  "auth.login",
  "auth.login_failed",
  "auth.logout",
  "auth.password_changed",
  "auth.password_reset_issued",
  "auth.password_reset_completed",
  "account.session_revoked",
  "account.other_sessions_revoked",
  "staff.role_changed",
  "staff.deactivated",
  "staff.reactivated",
  "staff.invitation.created",
  "staff.invitation.accepted",
  "staff.invitation.revoked",
  "org.registered",
] as const;

export const DEFAULT_DIGEST_DAYS = 7;
export const MAX_DIGEST_DAYS = 90;
export const MAX_TOP_EMAILS = 5;
export const MAX_RECENT_EVENTS = 25;

export interface DigestActionCount {
  action: string;
  count: number;
}

export interface DigestEmailCount {
  email: string;
  count: number;
}

export interface DigestEvent {
  action: string;
  createdAt: string;
  actorId: string | null;
  meta: unknown;
  metaUnreadable: boolean;
}

export interface SecurityDigest {
  generatedAt: string;
  windowDays: number;
  since: string;
  total: number;
  byAction: DigestActionCount[];
  failedLogins: {
    total: number;
    distinctEmails: number;
    topEmails: DigestEmailCount[];
  };
  recent: DigestEvent[];
}

function requireAdmin(principal: Principal): void {
  if (!roleAllows(principal.role, "admin")) {
    throw new SecurityDigestError("forbidden for this role", 403);
  }
}

/** Days for the digest window: missing/invalid → default, clamped 1..MAX. */
export function normalizeDigestDays(raw: unknown): number {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (!Number.isFinite(n)) return DEFAULT_DIGEST_DAYS;
  const i = Math.trunc(n);
  return Math.min(MAX_DIGEST_DAYS, Math.max(1, i));
}

function parseMeta(metaJson: string): { meta: unknown; unreadable: boolean } {
  try {
    return { meta: JSON.parse(metaJson), unreadable: false };
  } catch {
    return { meta: null, unreadable: true };
  }
}

export async function securityDigest(
  principal: Principal,
  options: { days?: unknown; now?: Date } = {},
): Promise<SecurityDigest> {
  requireAdmin(principal);
  const windowDays = normalizeDigestDays(options.days);
  const now = options.now ?? new Date();
  const since = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);

  const rows = await db.auditLog.findMany({
    where: {
      organizationId: principal.organizationId,
      action: { in: [...SECURITY_ACTIONS] },
      createdAt: { gte: since },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { action: true, createdAt: true, actorId: true, metaJson: true },
  });

  const counts = new Map<string, number>();
  const emailCounts = new Map<string, number>();
  let failedLoginTotal = 0;

  for (const row of rows) {
    counts.set(row.action, (counts.get(row.action) ?? 0) + 1);
    if (row.action === "auth.login_failed") {
      failedLoginTotal += 1;
      const { meta } = parseMeta(row.metaJson);
      const email =
        meta && typeof meta === "object" && typeof (meta as { email?: unknown }).email === "string"
          ? (meta as { email: string }).email.slice(0, 254)
          : null;
      if (email) emailCounts.set(email, (emailCounts.get(email) ?? 0) + 1);
    }
  }

  return {
    generatedAt: now.toISOString(),
    windowDays,
    since: since.toISOString(),
    total: rows.length,
    byAction: [...counts.entries()]
      .map(([action, count]) => ({ action, count }))
      .sort((a, b) => b.count - a.count || a.action.localeCompare(b.action)),
    failedLogins: {
      total: failedLoginTotal,
      distinctEmails: emailCounts.size,
      topEmails: [...emailCounts.entries()]
        .map(([email, count]) => ({ email, count }))
        .sort((a, b) => b.count - a.count || a.email.localeCompare(b.email))
        .slice(0, MAX_TOP_EMAILS),
    },
    recent: rows.slice(0, MAX_RECENT_EVENTS).map((row) => {
      const { meta, unreadable } = parseMeta(row.metaJson);
      return {
        action: row.action,
        createdAt: row.createdAt.toISOString(),
        actorId: row.actorId ?? null,
        meta,
        metaUnreadable: unreadable,
      };
    }),
  };
}
