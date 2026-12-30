/**
 * Organisation-scoped audit log read/export (SEC-009 groundwork).
 *
 * The write side (`audit()` in api-helpers.ts) is best-effort by design. This
 * module is the read side: admin-only, always filtered by the principal's
 * organisation, never by a caller-supplied org id. Rows with a null
 * `organizationId` (system / pre-attribution rows) are not exposed through an
 * organisation's view.
 *
 * Audit metadata is a stored JSON boundary: unreadable rows are returned with
 * `meta: null` and `metaUnreadable: true` rather than throwing the whole page.
 * The export route serialises the same view; there is no CSV string-building
 * (and therefore no spreadsheet-formula injection surface) in this module.
 *
 * Each new row carries its audit-chain sequence/hash fields. Legacy rows remain
 * readable with `chain: null`; verification is exposed separately because a
 * chain check must read the whole chain, not just this page. This does not claim
 * the database cannot be edited by an operator with write access — see
 * `audit-chain.ts` for the boundary of the tamper-evidence claim.
 */
import { db } from "@/lib/db";
import { roleAllows } from "@/lib/auth-gate";
import {
  verifyAuditChain,
  type AuditChainVerification,
} from "@/lib/audit-chain";
import type { Principal } from "@/lib/session";

export class AuditQueryError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AuditQueryError";
    this.status = status;
  }
}

export const DEFAULT_AUDIT_LIMIT = 50;
export const MAX_AUDIT_LIST_LIMIT = 200;
export const MAX_AUDIT_EXPORT_LIMIT = 5_000;
export const AUDIT_ACTION_RE = /^[a-z][a-z0-9_.-]{0,80}$/i;

export interface AuditEventView {
  id: string;
  organizationId: string;
  actorId: string | null;
  action: string;
  meta: unknown;
  metaUnreadable: boolean;
  createdAt: string;
  chain: {
    chainId: string;
    seq: number;
    prevHash: string | null;
    entryHash: string;
  } | null;
}

function requireAdmin(principal: Principal): void {
  if (!roleAllows(principal.role, "admin")) {
    throw new AuditQueryError("forbidden for this role", 403);
  }
  if (!principal.organizationId) {
    throw new AuditQueryError("organisation is required", 400);
  }
}

/** Clamp a list/export limit. Missing or non-integer values use the default. */
export function normalizeAuditLimit(
  raw: unknown,
  max = MAX_AUDIT_LIST_LIMIT,
  fallback = DEFAULT_AUDIT_LIMIT,
): number {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isSafeInteger(n)) return fallback;
  return Math.min(max, Math.max(1, n));
}

export function parseAuditQuery(
  searchParams: URLSearchParams,
  maxLimit = MAX_AUDIT_LIST_LIMIT,
  defaultLimit = DEFAULT_AUDIT_LIMIT,
): { limit: number; action: string | null } {
  const limit = normalizeAuditLimit(searchParams.get("limit"), maxLimit, defaultLimit);
  const rawAction = (searchParams.get("action") ?? "").trim();
  if (rawAction && !AUDIT_ACTION_RE.test(rawAction)) {
    throw new AuditQueryError("action filter is not valid", 400);
  }
  return { limit, action: rawAction || null };
}

function toView(row: {
  id: string;
  organizationId: string | null;
  actorId: string | null;
  action: string;
  metaJson: string;
  createdAt: Date;
  chainId: string;
  seq: number | null;
  prevHash: string | null;
  entryHash: string | null;
}): AuditEventView {
  let meta: unknown = null;
  let metaUnreadable = false;
  try {
    meta = JSON.parse(row.metaJson);
  } catch {
    metaUnreadable = true;
  }
  return {
    id: row.id,
    organizationId: row.organizationId ?? "",
    actorId: row.actorId,
    action: row.action,
    meta,
    metaUnreadable,
    createdAt: row.createdAt.toISOString(),
    chain:
      row.seq !== null && row.entryHash !== null
        ? {
            chainId: row.chainId,
            seq: row.seq,
            prevHash: row.prevHash,
            entryHash: row.entryHash,
          }
        : null,
  };
}

async function queryRows(principal: Principal, take: number, action: string | null): Promise<AuditEventView[]> {
  requireAdmin(principal);
  if (action !== null && !AUDIT_ACTION_RE.test(action)) {
    throw new AuditQueryError("action filter is not valid", 400);
  }
  const rows = await db.auditLog.findMany({
    where: {
      organizationId: principal.organizationId,
      ...(action ? { action } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });
  return rows.map(toView);
}

export async function listAuditEvents(
  principal: Principal,
  query: { limit?: number; action?: string | null } = {},
): Promise<AuditEventView[]> {
  return await queryRows(
    principal,
    normalizeAuditLimit(query.limit, MAX_AUDIT_LIST_LIMIT),
    query.action ?? null,
  );
}

export async function exportAuditEvents(
  principal: Principal,
  query: { limit?: number; action?: string | null } = {},
): Promise<{
  organizationId: string;
  generatedAt: string;
  count: number;
  truncated: boolean;
  events: AuditEventView[];
}> {
  const requested = normalizeAuditLimit(
    query.limit === undefined ? MAX_AUDIT_EXPORT_LIMIT : query.limit,
    MAX_AUDIT_EXPORT_LIMIT,
    MAX_AUDIT_EXPORT_LIMIT,
  );
  // Fetch one extra row to report truncation honestly without a second query.
  const rows = await queryRows(principal, requested + 1, query.action ?? null);
  const truncated = rows.length > requested;
  const events = rows.slice(0, requested);
  return {
    organizationId: principal.organizationId,
    generatedAt: new Date().toISOString(),
    count: events.length,
    truncated,
    events,
  };
}

/** Verify the caller's own organisation chain. Admin-only; never accepts an
 *  organisation id from the caller. No cross-tenant rows or metadata return. */
export async function verifyOrganizationAuditChain(
  principal: Principal,
): Promise<AuditChainVerification> {
  requireAdmin(principal);
  return await verifyAuditChain(principal.organizationId);
}
