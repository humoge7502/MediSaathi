import { db } from "@/lib/db";
import { ok, fail, audit, readJson, bodyError } from "@/lib/api-helpers";
import { codeHint } from "@/lib/join-code";
import { scopeFor } from "@/lib/session";
import { guardWith, isRefusal } from "@/lib/auth-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LINK_ID_RE = /^[a-z0-9]{20,36}$/i;

/**
 * POST /api/family/revoke — revoke one caregiver link for the patient this
 * caller's organisation serves. The linked code is refused afterwards by both
 * the caregiver feed (GET /api/family with Authorization: Bearer) and acknowledgement-by-code. Another
 * patient's link id answers exactly like a missing/revoked id (404); the owner
 * never sees another patient's code or name. Capability: care_write.
 */
export async function POST(req: Request) {
  const gate = await guardWith("care_write");
  if (isRefusal(gate)) return gate;

  let body: { linkId?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const linkId = typeof body?.linkId === "string" ? body.linkId : "";
  if (!LINK_ID_RE.test(linkId)) return fail("linkId is required", 400);

  const patient = await scopeFor(gate);
  if (!patient) return fail("Caregiver link not found", 404);
  const link = await db.caregiverLink.findFirst({
    where: { id: linkId, patientId: patient.id, revokedAt: null },
    select: { caregiverName: true, code: true },
  });
  if (!link) return fail("Caregiver link not found", 404);

  const updated = await db.caregiverLink.updateMany({
    where: { id: linkId, patientId: patient.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (updated.count === 0) return fail("Caregiver link not found", 404);

  await audit(
    "family.revoked",
    { linkId, caregiverName: link.caregiverName, code: codeHint(link.code) },
    { organizationId: gate.organizationId, actorId: gate.userId },
  );
  return ok({ revoked: true });
}
