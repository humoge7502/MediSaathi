import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { addQueueComment, listQueueComments } from "@/lib/queue-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/queue/comment?prescriptionId=...&fieldIndex=... — append-only
 * reviewer comments on a queued field (fieldIndex optional). Scoped like the
 * queue history: a missing or foreign prescription answers with an empty list.
 * Capability: read.
 */
export async function GET(req: Request) {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;

  const url = new URL(req.url);
  const prescriptionId = url.searchParams.get("prescriptionId");
  if (!prescriptionId) return fail("prescriptionId is required");
  const rawIndex = url.searchParams.get("fieldIndex");
  let fieldIndex: number | null = null;
  if (rawIndex !== null) {
    const parsed = Number(rawIndex);
    if (!Number.isInteger(parsed) || parsed < 0) {
      return fail("fieldIndex must be a non-negative integer");
    }
    fieldIndex = parsed;
  }
  return ok(await listQueueComments(gate, prescriptionId, fieldIndex));
}

/**
 * POST /api/queue/comment — append a reviewer comment to a queue item.
 * Capability: clinical_write. Body: { prescriptionId, fieldIndex, body }.
 * Comments never change the queue state or the verdict; they are append-only.
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;

  let body: { prescriptionId?: unknown; fieldIndex?: unknown; body?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const result = await addQueueComment(gate, {
    prescriptionId: input.prescriptionId,
    fieldIndex: input.fieldIndex,
    body: input.body,
  });
  if (!result.ok) return fail(result.error, result.status);
  return ok({ comment: result.comment });
}
