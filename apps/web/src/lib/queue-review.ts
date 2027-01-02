/**
 * Pharmacist review workflow extensions (Phase Five D): assignment and comments
 * on the persisted confirm queue.
 *
 * The queue's safety law does not change here: a pending row still blocks plan
 * generation, the first human resolution still wins, and a terminal row is
 * never re-mutated. This module only adds WHO is looking at a pending item and
 * a place to record what reviewers said about it.
 *
 * SECURITY / TENANCY. Every function takes the authenticated `Principal` and
 * resolves the prescription through the same served-patient scope the queue
 * routes use (`scopeFor` + `prescriptionInScope`). A missing row and a row
 * outside scope return the same `No queue row for that field` error so the API
 * is not an existence oracle. An assignee must be a user of the caller's own
 * organisation AND hold the `clinical_write` capability — an assignee id from
 * another clinic, or a viewer/caregiver id, is refused.
 *
 * ATTRIBUTION. Every write passes `{organizationId, actorId}` to the audit log,
 * and a comment stores the principal's `userId` (NULL on the demo/dev-open path,
 * never a guessed id) and role. Comments are append-only; there is no edit or
 * delete.
 */
import type { ConfirmQueueItem } from "@prisma/client";
import { db } from "@/lib/db";
import { audit, prescriptionInScope } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import { isRole, scopeFor, type Principal } from "@/lib/session";

/** Same text as the queue routes' anti-oracle 404. */
export const QUEUE_ITEM_NOT_FOUND = "No queue row for that field";

const MAX_FIELD_INDEX = 1000;
const MAX_COMMENT_LENGTH = 2000;
const MAX_ESCALATION_REASON = 1000;
const MAX_RESOLVED_RECORD_LIMIT = 50;
const RESOLVED_RECORD_DEFAULT_LIMIT = 25;
const FORBIDDEN_CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export type QueueReviewResult<T> =
  | ({ ok: true } & T)
  | { ok: false; status: number; error: string };

export interface QueueCommentView {
  id: string;
  prescriptionId: string;
  fieldIndex: number;
  authorId: string | null;
  authorRole: string;
  body: string;
  createdAt: string;
}

export interface QueueEscalationView {
  escalated: boolean;
  escalatedAt: string | null;
  escalatedById: string | null;
  reason: string;
  routedToId: string | null;
}

export interface ResolvedQueueRecordView {
  id: string;
  prescriptionId: string;
  fieldIndex: number;
  rawText: string;
  resolvedBrand: string | null;
  state: "confirmed" | "rejected";
  resolvedAt: string;
  actor: string;
  actorId: string | null;
  actorRole: string | null;
  note: string;
}

function isValidIndex(fieldIndex: unknown): fieldIndex is number {
  return Number.isSafeInteger(fieldIndex) && (fieldIndex as number) >= 0 && (fieldIndex as number) <= MAX_FIELD_INDEX;
}

async function prescriptionInPrincipalScope(principal: Principal, prescriptionId: string): Promise<boolean> {
  const scope = await scopeFor(principal);
  const prescription = await db.prescription.findUnique({
    where: { id: prescriptionId },
    select: { patientId: true, claimedAt: true },
  });
  return !!prescription && prescriptionInScope(prescription, scope?.id ?? null);
}

type RowLookup =
  | { ok: false; status: number; error: string }
  | { ok: true; row: ConfirmQueueItem; prescriptionId: string; fieldIndex: number };

async function queueRowInScope(principal: Principal, prescriptionId: unknown, fieldIndex: unknown): Promise<RowLookup> {
  if (typeof prescriptionId !== "string" || prescriptionId.length === 0 || prescriptionId.length > 64) {
    return { ok: false, status: 400, error: "prescriptionId is required" };
  }
  if (!isValidIndex(fieldIndex)) {
    return { ok: false, status: 400, error: "fieldIndex must be a non-negative integer" };
  }
  if (!(await prescriptionInPrincipalScope(principal, prescriptionId))) {
    return { ok: false, status: 404, error: QUEUE_ITEM_NOT_FOUND };
  }
  const row = await db.confirmQueueItem.findUnique({
    where: { prescriptionId_fieldIndex: { prescriptionId, fieldIndex } },
  });
  if (!row) return { ok: false, status: 404, error: QUEUE_ITEM_NOT_FOUND };
  return { ok: true, row, prescriptionId, fieldIndex };
}

/**
 * Assign (or with `assigneeId: null`, unassign) a pending queue item to a
 * clinical reviewer of the caller's organisation.
 */
export async function assignQueueItem(
  principal: Principal,
  input: { prescriptionId: unknown; fieldIndex: unknown; assigneeId: unknown },
): Promise<QueueReviewResult<{ assignedToId: string | null }>> {
  const found = await queueRowInScope(principal, input.prescriptionId, input.fieldIndex);
  if (!found.ok) return found;
  const { row, prescriptionId, fieldIndex } = found;

  let assigneeId: string | null = null;
  if (input.assigneeId !== null) {
    if (typeof input.assigneeId !== "string" || input.assigneeId.length === 0 || input.assigneeId.length > 64) {
      return { ok: false, status: 400, error: "assigneeId must be a user id or null" };
    }
    const assignee = await db.user.findUnique({
      where: { id: input.assigneeId },
      select: { id: true, organizationId: true, role: true, disabledAt: true },
    });
    const role = assignee && isRole(assignee.role) ? assignee.role : "viewer";
    // ONE ANSWER for "no such user", "another organisation's user" and "role
    // cannot resolve a clinical field": an assignee lookup must not become a
    // cross-tenant user-enumeration oracle.
    if (!assignee || assignee.organizationId !== principal.organizationId || assignee.disabledAt || !roleAllows(role, "clinical_write")) {
      return {
        ok: false,
        status: 422,
        error: "assignee is not a clinical reviewer in this organisation",
      };
    }
    assigneeId = assignee.id;
  }

  if (row.state !== "pending") {
    return { ok: false, status: 409, error: "queue item is already resolved" };
  }

  await db.confirmQueueItem.update({ where: { id: row.id }, data: { assignedToId: assigneeId } });
  await audit(
    assigneeId ? "queue.assigned" : "queue.unassigned",
    { prescriptionId, fieldIndex, assigneeId },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  return { ok: true, assignedToId: assigneeId };
}

/**
 * Flag a pending queue item for escalation with a reviewer-authored reason, or
 * clear the flag. This never changes state, assignment, verdict or plan access.
 * Missing/foreign/unclaimed rows share the queue's anti-oracle 404; resolved
 * items are refused; invalid input is 400.
 */
export async function setQueueEscalation(
  principal: Principal,
  input: {
    prescriptionId: unknown;
    fieldIndex: unknown;
    escalated: unknown;
    reason?: unknown;
    routeToId?: unknown;
  },
): Promise<QueueReviewResult<{ escalation: QueueEscalationView }>> {
  const found = await queueRowInScope(principal, input.prescriptionId, input.fieldIndex);
  if (!found.ok) return found;
  const { row, prescriptionId, fieldIndex } = found;
  if (typeof input.escalated !== "boolean") {
    return { ok: false, status: 400, error: "escalated must be true or false" };
  }
  if (row.state !== "pending") {
    return { ok: false, status: 409, error: "queue item is already resolved" };
  }

  let reason = "";
  let routedToId: string | null = null;
  if (input.escalated) {
    if (typeof input.reason !== "string") {
      return { ok: false, status: 400, error: "escalation reason is required" };
    }
    reason = input.reason.trim();
    if (!reason) return { ok: false, status: 400, error: "escalation reason is required" };
    if (reason.length > MAX_ESCALATION_REASON) {
      return {
        ok: false,
        status: 400,
        error: `escalation reason is too long (max ${MAX_ESCALATION_REASON} characters)`,
      };
    }
    if (FORBIDDEN_CONTROL_CHARS.test(reason)) {
      return { ok: false, status: 400, error: "escalation reason contains control characters" };
    }
    if (input.routeToId !== undefined && input.routeToId !== null) {
      if (
        typeof input.routeToId !== "string" ||
        input.routeToId.length === 0 ||
        input.routeToId.length > 64
      ) {
        return { ok: false, status: 400, error: "routeToId must be a user id or null" };
      }
      const routed = await db.user.findUnique({
        where: { id: input.routeToId },
        select: { id: true, organizationId: true, role: true, disabledAt: true },
      });
      const routedRole = routed && isRole(routed.role) ? routed.role : "viewer";
      // ONE ANSWER for "no such user", "another organisation's user", "disabled"
      // and "role cannot resolve a clinical field" — same anti-oracle law as
      // assignQueueItem.
      if (
        !routed ||
        routed.organizationId !== principal.organizationId ||
        routed.disabledAt ||
        !roleAllows(routedRole, "clinical_write")
      ) {
        return {
          ok: false,
          status: 422,
          error: "routeTo is not a clinical reviewer in this organisation",
        };
      }
      routedToId = routed.id;
    }
  }

  const updated = await db.confirmQueueItem.update({
    where: { id: row.id },
    data: input.escalated
      ? {
          escalatedAt: new Date(),
          escalatedById: principal.userId,
          escalationReason: reason,
          escalatedToId: routedToId,
        }
      : { escalatedAt: null, escalatedById: null, escalationReason: "", escalatedToId: null },
    select: { escalatedAt: true, escalatedById: true, escalationReason: true, escalatedToId: true },
  });
  await audit(
    input.escalated ? "queue.escalated" : "queue.escalation_cleared",
    { prescriptionId, fieldIndex, routedToId: updated.escalatedToId },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  return {
    ok: true,
    escalation: {
      escalated: updated.escalatedAt !== null,
      escalatedAt: updated.escalatedAt ? updated.escalatedAt.toISOString() : null,
      escalatedById: updated.escalatedById,
      reason: updated.escalationReason,
      routedToId: updated.escalatedToId,
    },
  };
}

function commentBodyProblem(raw: unknown): string | null {
  if (typeof raw !== "string") return "comment is required";
  const body = raw.trim();
  if (!body) return "comment is required";
  if (body.length > MAX_COMMENT_LENGTH) return `comment is too long (max ${MAX_COMMENT_LENGTH} characters)`;
  if (FORBIDDEN_CONTROL_CHARS.test(body)) return "comment contains control characters";
  return null;
}

/** Append a reviewer comment to a queue item. Append-only: no edit, no delete. */
export async function addQueueComment(
  principal: Principal,
  input: { prescriptionId: unknown; fieldIndex: unknown; body: unknown },
): Promise<QueueReviewResult<{ comment: QueueCommentView }>> {
  const found = await queueRowInScope(principal, input.prescriptionId, input.fieldIndex);
  if (!found.ok) return found;
  const { row, prescriptionId, fieldIndex } = found;

  const problem = commentBodyProblem(input.body);
  if (problem) return { ok: false, status: 400, error: problem };

  const body = (input.body as string).trim();
  const comment = await db.queueComment.create({
    data: {
      prescriptionId,
      fieldIndex,
      authorId: principal.userId,
      authorRole: principal.role,
      body,
    },
  });
  await audit(
    "queue.comment",
    { prescriptionId: comment.prescriptionId, fieldIndex: comment.fieldIndex, commentId: comment.id },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  return {
    ok: true,
    comment: {
      id: comment.id,
      prescriptionId: comment.prescriptionId,
      fieldIndex: comment.fieldIndex,
      authorId: comment.authorId,
      authorRole: comment.authorRole,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
    },
  };
}

/**
 * Comments for one prescription (optionally one field), newest last. Out-of-
 * scope and missing prescriptions answer with the same empty list the history
 * route returns.
 */
export async function listQueueComments(
  principal: Principal,
  prescriptionId: string | null,
  fieldIndex?: number | null,
): Promise<{ comments: QueueCommentView[]; count: number }> {
  if (!prescriptionId || !(await prescriptionInPrincipalScope(principal, prescriptionId))) {
    return { comments: [], count: 0 };
  }
  if (fieldIndex !== undefined && fieldIndex !== null && !isValidIndex(fieldIndex)) {
    return { comments: [], count: 0 };
  }
  const rows = await db.queueComment.findMany({
    where: {
      prescriptionId,
      ...(fieldIndex !== undefined && fieldIndex !== null ? { fieldIndex } : {}),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 500,
  });
  const comments = rows.map((row) => ({
    id: row.id,
    prescriptionId: row.prescriptionId,
    fieldIndex: row.fieldIndex,
    authorId: row.authorId,
    authorRole: row.authorRole,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
  }));
  return { comments, count: comments.length };
}

export interface AssignableReviewer {
  id: string;
  email: string;
  role: string;
}

/**
 * Users of the caller's organisation who hold the clinical_write capability and
 * can therefore be assigned a queue item. Restricted to callers who could
 * assign (clinical_write) — a viewer/caregiver cannot enumerate staff accounts.
 */
export async function listAssignableReviewers(principal: Principal): Promise<AssignableReviewer[]> {
  const users = await db.user.findMany({
    where: { organizationId: principal.organizationId, disabledAt: null },
    select: { id: true, email: true, role: true },
    orderBy: { email: "asc" },
  });
  return users
    .filter((u) => roleAllows(isRole(u.role) ? u.role : "viewer", "clinical_write"))
    .map((u) => ({ id: u.id, email: u.email, role: u.role }));
}

/**
 * Read-only resolved-review records for the served patient, newest first. A
 * record exists only when the terminal queue row has a matching resolution
 * transition; a terminal row without a transition is never turned into an
 * invented approval. The transition supplies resolvedAt, actor/actorId and
 * note; actorRole is resolved only for users of the caller's organisation, so
 * a cross-organisation actor is not named beyond the stored label. No staff
 * email is returned.
 */
export async function listResolvedQueueRecords(
  principal: Principal,
  options: { limit?: unknown } = {},
): Promise<{ records: ResolvedQueueRecordView[]; count: number }> {
  const scope = await scopeFor(principal);
  if (!scope) return { records: [], count: 0 };

  const rawLimit = options.limit;
  const limit =
    typeof rawLimit === "number" && Number.isSafeInteger(rawLimit) && rawLimit >= 1
      ? Math.min(MAX_RESOLVED_RECORD_LIMIT, rawLimit)
      : RESOLVED_RECORD_DEFAULT_LIMIT;

  const items = await db.confirmQueueItem.findMany({
    where: {
      state: { in: ["confirmed", "rejected"] },
      prescription: { patientId: scope.id, claimedAt: { not: null } },
    },
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: {
      id: true,
      prescriptionId: true,
      fieldIndex: true,
      rawText: true,
      resolvedBrand: true,
      state: true,
    },
  });
  if (items.length === 0) return { records: [], count: 0 };

  const prescriptionIds = [...new Set(items.map((item) => item.prescriptionId))];
  const transitions = await db.queueTransition.findMany({
    where: {
      prescriptionId: { in: prescriptionIds },
      toState: { in: ["confirmed", "rejected"] },
    },
    orderBy: { createdAt: "asc" },
    select: {
      prescriptionId: true,
      fieldIndex: true,
      toState: true,
      actor: true,
      actorId: true,
      note: true,
      createdAt: true,
    },
  });
  const transitionByKey = new Map<string, (typeof transitions)[number]>();
  for (const transition of transitions) {
    const key = `${transition.prescriptionId}:${transition.fieldIndex}`;
    if (!transitionByKey.has(key)) transitionByKey.set(key, transition);
  }

  const actorIds = [
    ...new Set(
      transitions
        .map((transition) => transition.actorId)
        .filter((actorId): actorId is string => actorId !== null),
    ),
  ];
  const users = actorIds.length
    ? await db.user.findMany({
        where: { id: { in: actorIds }, organizationId: principal.organizationId },
        select: { id: true, role: true },
      })
    : [];
  const roleById = new Map(users.map((user) => [user.id, user.role]));

  const records: ResolvedQueueRecordView[] = [];
  for (const item of items) {
    const transition = transitionByKey.get(`${item.prescriptionId}:${item.fieldIndex}`);
    if (!transition || transition.toState !== item.state) continue;
    records.push({
      id: item.id,
      prescriptionId: item.prescriptionId,
      fieldIndex: item.fieldIndex,
      rawText: item.rawText,
      resolvedBrand: item.resolvedBrand,
      state: item.state === "rejected" ? "rejected" : "confirmed",
      resolvedAt: transition.createdAt.toISOString(),
      actor: transition.actor,
      actorId: transition.actorId,
      actorRole: transition.actorId ? (roleById.get(transition.actorId) ?? null) : null,
      note: transition.note,
    });
  }
  records.sort(
    (a, b) => b.resolvedAt.localeCompare(a.resolvedAt) || a.id.localeCompare(b.id),
  );
  return { records, count: records.length };
}

export interface EscalatedQueueRecordView {
  id: string;
  prescriptionId: string;
  fieldIndex: number;
  rawText: string;
  readingConfidence: number;
  why: string;
  escalatedAt: string;
  escalatedById: string | null;
  escalatedByRole: string | null;
  reason: string;
  routedToId: string | null;
  routedToRole: string | null;
}

/**
 * Pending queue items carrying an escalation flag for the served patient,
 * newest escalation first. Read-only: the list never changes queue state,
 * assignment, verdict or plan access. `escalatedByRole` is resolved only for
 * users of the caller's organisation; no staff email is returned.
 */
export async function listEscalatedQueueRecords(
  principal: Principal,
  options: { limit?: unknown } = {},
): Promise<{ records: EscalatedQueueRecordView[]; count: number }> {
  const scope = await scopeFor(principal);
  if (!scope) return { records: [], count: 0 };

  const rawLimit = options.limit;
  const limit =
    typeof rawLimit === "number" && Number.isSafeInteger(rawLimit) && rawLimit >= 1
      ? Math.min(MAX_RESOLVED_RECORD_LIMIT, rawLimit)
      : RESOLVED_RECORD_DEFAULT_LIMIT;

  const items = await db.confirmQueueItem.findMany({
    where: {
      state: "pending",
      escalatedAt: { not: null },
      prescription: { patientId: scope.id, claimedAt: { not: null } },
    },
    orderBy: [{ escalatedAt: "desc" }, { id: "desc" }],
    take: limit,
    select: {
      id: true,
      prescriptionId: true,
      fieldIndex: true,
      rawText: true,
      readingConfidence: true,
      why: true,
      escalatedAt: true,
      escalatedById: true,
      escalationReason: true,
      escalatedToId: true,
    },
  });
  if (items.length === 0) return { records: [], count: 0 };

  const escalatorIds = [
    ...new Set(
      [
        ...items.map((item) => item.escalatedById),
        ...items.map((item) => item.escalatedToId),
      ].filter((id): id is string => id !== null),
    ),
  ];
  const users = escalatorIds.length
    ? await db.user.findMany({
        where: { id: { in: escalatorIds }, organizationId: principal.organizationId },
        select: { id: true, role: true },
      })
    : [];
  const roleById = new Map(users.map((user) => [user.id, user.role]));

  const records: EscalatedQueueRecordView[] = items.map((item) => ({
    id: item.id,
    prescriptionId: item.prescriptionId,
    fieldIndex: item.fieldIndex,
    rawText: item.rawText,
    readingConfidence: item.readingConfidence,
    why: item.why,
    escalatedAt: (item.escalatedAt ?? new Date(0)).toISOString(),
    escalatedById: item.escalatedById,
    escalatedByRole: item.escalatedById
      ? (roleById.get(item.escalatedById) ?? null)
      : null,
    reason: item.escalationReason,
    routedToId: item.escalatedToId,
    routedToRole: item.escalatedToId
      ? (roleById.get(item.escalatedToId) ?? null)
      : null,
  }));
  return { records, count: records.length };
}
