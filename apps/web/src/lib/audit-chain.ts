/**
 * Tamper-evident audit chains (SEC-009 follow-on).
 *
 * Every new AuditLog row is appended with a per-organisation monotonic `seq`
 * and a SHA-256 `entryHash` over its immutable fields plus the previous link.
 * `AuditChainHead` records the committed tail, so deletion of the newest rows
 * is detectable as a head mismatch as well as tampering in the middle.
 *
 * WHAT THIS DOES AND DOES NOT PROVE
 * ---------------------------------
 * A verifier can detect changed fields, an inserted/reordered/deleted link, a
 * missing sequence, an unsigned row inserted into a chain, or a truncated tail
 * relative to the stored head. It cannot prevent a database administrator from
 * deleting or recomputing the entire chain and head. This is tamper-evidence,
 * not an external notary or immutable ledger. Anchor the head outside the
 * database if that stronger property is required.
 *
 * Rows written before these columns existed have seq/entryHash NULL and are
 * deliberately left unchanged. They remain readable in the audit view. They
 * are not represented as verified.
 */
import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/db";

export const SYSTEM_AUDIT_CHAIN_ID = "__system__";
export const AUDIT_CHAIN_DOMAIN = "medisaathi.audit.v1";
const MAX_APPEND_ATTEMPTS = 6;

export interface AuditChainFields {
  id: string;
  chainId: string;
  seq: number;
  prevHash: string | null;
  organizationId: string | null;
  actorId: string | null;
  action: string;
  metaJson: string;
  createdAt: Date | string;
}

export interface AuditChainProblem {
  code:
    | "missing_head"
    | "missing_entries"
    | "sequence_gap"
    | "prev_hash_mismatch"
    | "entry_hash_mismatch"
    | "head_mismatch"
    | "unhashed_entries";
  seq?: number;
  detail?: string;
}

export interface AuditChainVerification {
  chainId: string;
  hasChain: boolean;
  valid: boolean;
  entries: number;
  unhashedEntries: number;
  headSeq: number | null;
  computedSeq: number | null;
  headHash: string | null;
  computedHash: string | null;
  problems: AuditChainProblem[];
}

export interface AppendAuditEntryInput {
  organizationId: string | null;
  actorId: string | null;
  action: string;
  metaJson: string;
}

export interface AppendedAuditEntry {
  id: string;
  chainId: string;
  seq: number;
  prevHash: string | null;
  entryHash: string;
  createdAt: string;
}

export function auditChainId(organizationId: string | null | undefined): string {
  return organizationId && organizationId.length > 0
    ? organizationId
    : SYSTEM_AUDIT_CHAIN_ID;
}

/** Domain-separated, fixed-order input. Do not reorder: hashes would change. */
export function canonicalAuditPayload(fields: AuditChainFields): string {
  const createdAt =
    fields.createdAt instanceof Date
      ? fields.createdAt.toISOString()
      : new Date(fields.createdAt).toISOString();
  return JSON.stringify([
    AUDIT_CHAIN_DOMAIN,
    fields.chainId,
    fields.seq,
    fields.prevHash,
    fields.id,
    fields.organizationId,
    fields.actorId,
    fields.action,
    fields.metaJson,
    createdAt,
  ]);
}

export function computeAuditEntryHash(fields: AuditChainFields): string {
  return createHash("sha256").update(canonicalAuditPayload(fields)).digest("hex");
}

function isRetryableAppendError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (
    code === "P1008" ||
    code === "P2002" ||
    code === "P2028" ||
    code === "P2034"
  ) {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /SQLITE_BUSY|database is locked|unique constraint|transaction.*(closed|expired)/i.test(
    message,
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Serialize local appends before the database transaction. Multi-process
 * writers are made safe by the unique (chainId, seq) constraint plus a bounded
 * retry; an append failure returns null so audit remains best-effort and cannot
 * break a clinical request (the pre-existing contract of audit()).
 */
const globalForAudit = globalThis as typeof globalThis & {
  __medisaathiAuditTail?: Promise<void>;
};

async function withLocalAuditSerialization<T>(work: () => Promise<T>): Promise<T> {
  const previous = globalForAudit.__medisaathiAuditTail ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForAudit.__medisaathiAuditTail = current;
  await previous.catch(() => undefined);
  try {
    return await work();
  } finally {
    release();
    if (globalForAudit.__medisaathiAuditTail === current) {
      globalForAudit.__medisaathiAuditTail = undefined;
    }
  }
}

export async function appendAuditEntry(
  input: AppendAuditEntryInput,
): Promise<AppendedAuditEntry | null> {
  return withLocalAuditSerialization(async () => {
    for (let attempt = 0; attempt < MAX_APPEND_ATTEMPTS; attempt += 1) {
      const chainId = auditChainId(input.organizationId);
      const organizationId = input.organizationId ?? null;
      const actorId = input.actorId ?? null;
      try {
        return await db.$transaction(async (tx) => {
          const head = await tx.auditChainHead.findUnique({ where: { chainId } });
          const seq = (head?.seq ?? 0) + 1;
          const prevHash = head?.headHash ?? null;
          const id = randomUUID();
          const createdAt = new Date();
          const entryHash = computeAuditEntryHash({
            id,
            chainId,
            seq,
            prevHash,
            organizationId,
            actorId,
            action: input.action,
            metaJson: input.metaJson,
            createdAt,
          });
          await tx.auditLog.create({
            data: {
              id,
              organizationId,
              actorId,
              action: input.action,
              metaJson: input.metaJson,
              createdAt,
              chainId,
              seq,
              prevHash,
              entryHash,
            },
          });
          if (head) {
            await tx.auditChainHead.update({
              where: { chainId },
              data: { seq, headHash: entryHash },
            });
          } else {
            await tx.auditChainHead.create({
              data: { chainId, seq, headHash: entryHash },
            });
          }
          return {
            id,
            chainId,
            seq,
            prevHash,
            entryHash,
            createdAt: createdAt.toISOString(),
          };
        });
      } catch (error) {
        if (attempt + 1 >= MAX_APPEND_ATTEMPTS || !isRetryableAppendError(error)) {
          return null;
        }
        await wait(5 * 2 ** attempt + Math.floor(Math.random() * 5));
      }
    }
    return null;
  });
}

/**
 * Verify one organisation's full hashed chain. Reads all hashed rows for that
 * chain, in sequence order, and returns only structural findings (no metadata
 * or other tenant content).
 */
export async function verifyAuditChain(chainId: string): Promise<AuditChainVerification> {
  const [head, rows, unhashedEntries] = await Promise.all([
    db.auditChainHead.findUnique({ where: { chainId } }),
    db.auditLog.findMany({
      where: { chainId, seq: { not: null } },
      orderBy: { seq: "asc" },
      select: {
        id: true,
        chainId: true,
        seq: true,
        prevHash: true,
        entryHash: true,
        organizationId: true,
        actorId: true,
        action: true,
        metaJson: true,
        createdAt: true,
      },
    }),
    db.auditLog.count({ where: { chainId, seq: null } }),
  ]);

  const problems: AuditChainProblem[] = [];
  if (unhashedEntries > 0) {
    problems.push({
      code: "unhashed_entries",
      detail: `${unhashedEntries} row(s) in this chain have no sequence/hash`,
    });
  }
  if (!head && rows.length === 0) {
    return {
      chainId,
      hasChain: false,
      valid: unhashedEntries === 0,
      entries: 0,
      unhashedEntries,
      headSeq: null,
      computedSeq: null,
      headHash: null,
      computedHash: null,
      problems,
    };
  }
  if (!head) problems.push({ code: "missing_head", detail: "chain rows exist without a head" });
  if (rows.length === 0) {
    problems.push({ code: "missing_entries", detail: "chain head exists without rows" });
  }

  let expectedSeq = 1;
  let previousStoredHash: string | null = null;
  let computedSeq: number | null = null;
  let computedHash: string | null = null;

  for (const row of rows) {
    const seq = row.seq as number;
    if (seq !== expectedSeq) {
      problems.push({
        code: "sequence_gap",
        seq,
        detail: `expected sequence ${expectedSeq}`,
      });
    }
    const expectedPrev = seq === 1 ? null : previousStoredHash;
    if (row.prevHash !== expectedPrev) {
      problems.push({
        code: "prev_hash_mismatch",
        seq,
        detail: "previous-link hash does not match the prior entry",
      });
    }
    const expectedHash = computeAuditEntryHash({
      id: row.id,
      chainId: row.chainId,
      seq,
      prevHash: row.prevHash,
      organizationId: row.organizationId,
      actorId: row.actorId,
      action: row.action,
      metaJson: row.metaJson,
      createdAt: row.createdAt,
    });
    if (row.entryHash !== expectedHash) {
      problems.push({ code: "entry_hash_mismatch", seq });
    }
    previousStoredHash = row.entryHash;
    computedSeq = seq;
    computedHash = row.entryHash;
    expectedSeq = seq + 1;
  }

  if (head) {
    if (computedSeq !== head.seq) {
      problems.push({
        code: "head_mismatch",
        detail: "stored head sequence differs from the computed chain tail",
      });
    }
    if (computedHash !== head.headHash) {
      problems.push({
        code: "head_mismatch",
        detail: "stored head hash differs from the computed chain tail",
      });
    }
  }

  const hasChain = Boolean(head) || rows.length > 0;
  return {
    chainId,
    hasChain,
    valid: problems.length === 0 && (head ? rows.length > 0 : rows.length === 0),
    entries: rows.length,
    unhashedEntries,
    headSeq: head?.seq ?? null,
    computedSeq,
    headHash: head?.headHash ?? null,
    computedHash,
    problems,
  };
}
