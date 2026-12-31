/**
 * Approval receipts (Phase Five D, tracker P5-30).
 *
 * One `ApprovalRecord` per resolved queue field, written in the same
 * transaction as the resolution (`resolveQueueField`). Each record carries a
 * SHA-256 `recordHash` over the decision tuple (receipt v1) so a later reader
 * can tell whether the row still matches what was recorded.
 *
 * This is a tamper-EVIDENT RECEIPT, not a cryptographic signature: there is no
 * key material in this system and anyone with write access to the database can
 * write a row — the same boundary the audit chain states for itself.
 */
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { roleAllows } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export class ApprovalError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApprovalError";
    this.status = status;
  }
}

export const APPROVAL_RECEIPT_VERSION = "medisaathi-approval-v1";
export const MAX_APPROVAL_RECORDS = 200;

export interface ApprovalReceiptFields {
  prescriptionId: string;
  fieldIndex: number;
  decision: string;
  actorId: string | null;
  decidedAt: Date;
  note: string;
}

export interface ApprovalRecordView {
  id: string;
  prescriptionId: string;
  fieldIndex: number;
  decision: string;
  actorId: string | null;
  actorLabel: string;
  note: string;
  decidedAt: string;
  recordHash: string;
  receiptValid: boolean;
}

/** Canonical JSON array the receipt hashes — field order is the contract. */
export function approvalReceiptText(fields: ApprovalReceiptFields): string {
  return JSON.stringify([
    APPROVAL_RECEIPT_VERSION,
    fields.prescriptionId,
    fields.fieldIndex,
    fields.decision,
    fields.actorId ?? "",
    fields.decidedAt.toISOString(),
    fields.note,
  ]);
}

export function approvalRecordHash(fields: ApprovalReceiptFields): string {
  return createHash("sha256").update(approvalReceiptText(fields), "utf8").digest("hex");
}

/** Whether a stored record still matches the hash of its own decision tuple. */
export function receiptValid(record: ApprovalReceiptFields & { recordHash: string }): boolean {
  return approvalRecordHash(record) === record.recordHash;
}

/**
 * List the approval records for one prescription in the caller's organisation,
 * each with a `receiptValid` flag and an overall `allValid`.
 */
export async function listApprovalRecords(
  principal: Principal,
  input: { prescriptionId?: unknown },
): Promise<{ prescriptionId: string; records: ApprovalRecordView[]; allValid: boolean }> {
  if (!roleAllows(principal.role, "read")) {
    throw new ApprovalError("forbidden for this role", 403);
  }
  const prescriptionId = typeof input.prescriptionId === "string" ? input.prescriptionId : "";
  if (!prescriptionId || prescriptionId.length > 64) {
    throw new ApprovalError("prescriptionId is required", 400);
  }
  const rows = await db.approvalRecord.findMany({
    where: { organizationId: principal.organizationId, prescriptionId },
    orderBy: [{ decidedAt: "asc" }, { id: "asc" }],
    take: MAX_APPROVAL_RECORDS,
    select: {
      id: true,
      prescriptionId: true,
      fieldIndex: true,
      decision: true,
      actorId: true,
      actorLabel: true,
      note: true,
      decidedAt: true,
      recordHash: true,
    },
  });
  const records: ApprovalRecordView[] = rows.map((r) => ({
    id: r.id,
    prescriptionId: r.prescriptionId,
    fieldIndex: r.fieldIndex,
    decision: r.decision,
    actorId: r.actorId,
    actorLabel: r.actorLabel,
    note: r.note,
    decidedAt: r.decidedAt.toISOString(),
    recordHash: r.recordHash,
    receiptValid: receiptValid({
      prescriptionId: r.prescriptionId,
      fieldIndex: r.fieldIndex,
      decision: r.decision,
      actorId: r.actorId,
      decidedAt: r.decidedAt,
      note: r.note,
      recordHash: r.recordHash,
    }),
  }));
  return { prescriptionId, records, allValid: records.every((r) => r.receiptValid) };
}
