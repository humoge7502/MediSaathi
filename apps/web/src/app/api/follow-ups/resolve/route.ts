import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { FollowUpError, resolveFollowUp } from "@/lib/follow-ups";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/follow-ups/resolve — resolve an open follow-up.
 * Body: { followUpId, status: "done" | "cancelled", note? }.
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: { followUpId?: unknown; status?: unknown; note?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const { followUp } = await resolveFollowUp(gate, input);
    return ok({ followUp });
  } catch (e) {
    if (e instanceof FollowUpError) return fail(e.message, e.status);
    return fail("Could not resolve the follow-up", 503);
  }
}
