import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { createFollowUp, FollowUpError, listFollowUps } from "@/lib/follow-ups";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/follow-ups?patientId=...&status=open|done|cancelled — a patient's
 * follow-ups for the caller's organisation with per-status counts. Clinical
 * roles only.
 */
export async function GET(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  const params = new URL(req.url).searchParams;
  try {
    const result = await listFollowUps(gate, {
      patientId: params.get("patientId"),
      status: params.get("status"),
    });
    return ok({ ...result });
  } catch (e) {
    if (e instanceof FollowUpError) return fail(e.message, e.status);
    return fail("Follow-ups unavailable", 503);
  }
}

/**
 * POST /api/follow-ups — create a follow-up task.
 * Body: { patientId, reason, dueAt? }.
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: { patientId?: unknown; reason?: unknown; dueAt?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const { followUp } = await createFollowUp(gate, input);
    return ok({ followUp });
  } catch (e) {
    if (e instanceof FollowUpError) return fail(e.message, e.status);
    return fail("Could not create the follow-up", 503);
  }
}
