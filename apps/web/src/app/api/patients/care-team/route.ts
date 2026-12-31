import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { CareTeamError, listCareTeam, setCareTeamMember } from "@/lib/care-team";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/patients/care-team?patientId=... — the patient's care team inside
 * the caller's organisation (ids, roles, timestamps; no staff email). Clinical
 * roles only.
 */
export async function GET(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  const patientId = new URL(req.url).searchParams.get("patientId");
  try {
    return ok(await listCareTeam(gate, patientId));
  } catch (e) {
    if (e instanceof CareTeamError) return fail(e.message, e.status);
    return fail("care team unavailable", 503);
  }
}

/**
 * POST /api/patients/care-team — assign or remove a care-team member.
 * Body: { patientId, userId, assigned: boolean }.
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: { patientId?: unknown; userId?: unknown; assigned?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    return ok(
      await setCareTeamMember(gate, {
        patientId: input.patientId,
        userId: input.userId,
        assigned: input.assigned,
      }),
    );
  } catch (e) {
    if (e instanceof CareTeamError) return fail(e.message, e.status);
    return fail("Could not update the care team", 503);
  }
}
