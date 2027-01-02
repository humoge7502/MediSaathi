import { db } from "@/lib/db";
import { ok, fail, audit, readJson, bodyError } from "@/lib/api-helpers";
import { CODE_RE, codeHint, familyCode } from "@/lib/join-code";
import { scopeFor } from "@/lib/session";
import { guardWith, isRefusal } from "@/lib/auth-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The join code is the ONLY credential in this surface: whoever presents it
 *  reads a relative's medication escalations. So it is drawn uniformly (see
 *  `lib/join-code`), never echoed back to a caller that did not already
 *  present it, and never written to the audit log in full. */
// Event ids are cuids; anything else is malformed input, not a lookup.
const EVENT_ID_RE = /^[a-z0-9]{20,36}$/i;

/** GET /api/family — caregiver feed with `Authorization: Bearer <code>` (or the
 *  authenticated patient view with no body/credential). Codes are never accepted
 *  in a URL: query strings leak into logs and browser history. */
export async function GET(req: Request) {
  // `new URL(req.url)` rather than `req.nextUrl`, so the handler is testable
  // with a plain Request (same law as the queue routes).
  const url = new URL(req.url);
  if (url.searchParams.has("code")) {
    return fail("Family codes are not accepted in the URL; send Authorization: Bearer", 400);
  }
  const authorization = req.headers.get("authorization");
  let code: string | null = null;
  if (authorization !== null) {
    const bearer = /^Bearer[ \t]+(\S+)$/i.exec(authorization.trim());
    if (!bearer || !CODE_RE.test(bearer[1])) return fail("Invalid family code", 403);
    code = bearer[1];
  }

  // SEC-001 / SEC-007: TWO ways in, and they are not the same authority.
  //
  // A caller presenting a valid join CODE in the Authorization header is a
  // caregiver: the code is the capability, it is drawn uniformly, disclosed once
  // at issuance, and the lookup below scopes it to this patient. Requiring a session as well
  // would mean a family member cannot check on a relative without an account —
  // which is the entire point of the feature.
  //
  // A caller presenting NO code is asking for the patient's own view, which
  // includes escalation events. That IS patient data and it must be
  // authenticated. The two paths diverge here, before any read.
  let patient: { id: string; name: string; contexts: string } | null = null;
  let asCaregiver = false;
  if (code) {
    if (!CODE_RE.test(code)) return fail("Invalid family code", 403);
    // The code identifies the patient directly. Resolving a principal first
    // would silently bind every caregiver to the default organisation's first
    // patient, so a code minted for any other patient or clinic would be
    // refused (and multi-patient clinics could not share a circle at all).
    const link = await db.caregiverLink.findUnique({
      where: { code },
      select: {
        patientId: true,
        revokedAt: true,
        patient: { select: { id: true, name: true, contexts: true } },
      },
    });
    if (!link || link.revokedAt) return fail("Invalid family code", 403);
    patient = link.patient;
    asCaregiver = true;
  } else {
    const gate = await guardWith("read");
    if (isRefusal(gate)) return gate;
    patient = await scopeFor(gate);
  }
  if (!patient) return ok({ patient: null, links: [], events: [] });

  const allLinks = await db.caregiverLink.findMany({
    where: { patientId: patient.id, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });
  // Legacy six-symbol codes are retired. Keep their rows for history, but do
  // not present their hints as if they were usable credentials in the circle.
  const links = allLinks.filter((l) => CODE_RE.test(l.code));
  const events = await db.escalationEvent.findMany({
    where: { patientId: patient.id },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  // The code is the capability, and there is no authentication in front of this
  // route — so "the caller is the owner" is not a thing the server can know. The
  // previous version reasoned that the no-code view was the patient's own and
  // returned `joinCode` plus every `links[].code` there, which meant any caller
  // who simply did not send a code collected the whole circle's credentials.
  // A code is now disclosed exactly once, to the caller that created the link
  // (POST below), and every read path returns only the hint.
  return ok({
    patient: { name: patient.name, contexts: patient.contexts },
    links: links.map((l) => ({
      id: l.id,
      caregiverName: l.caregiverName,
      relation: l.relation,
      hint: codeHint(l.code),
      ...(asCaregiver ? {} : { createdAt: l.createdAt }),
    })),
    events,
  });
}

/** POST /api/family — link a caregiver { caregiverName, relation } (generates join code). */
export async function POST(req: Request) {
  let body: { caregiverName?: string; relation?: string; action?: string; eventId?: string; code?: string };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }

  // The join code is the credential on the caregiver surface (GET above). A
  // caregiver holding a valid code can acknowledge an escalation on that same
  // patient's feed without creating an account; every other action still
  // requires an authenticated principal with care_write capability.
  if (body.action === "acknowledge_by_code") {
    const eventId = body.eventId;
    const code = body.code;
    if (typeof eventId !== "string" || !EVENT_ID_RE.test(eventId)) {
      return fail("Malformed eventId");
    }
    if (typeof code !== "string" || !CODE_RE.test(code)) {
      return fail("Invalid family code", 403);
    }
    const link = await db.caregiverLink.findUnique({
      where: { code },
      select: {
        patientId: true,
        revokedAt: true,
        patient: { select: { organizationId: true } },
      },
    });
    if (!link || link.revokedAt) return fail("Invalid family code", 403);
    const updated = await db.escalationEvent.updateMany({
      where: { id: eventId, patientId: link.patientId },
      data: { acknowledged: true },
    });
    if (updated.count === 0) return fail("No such escalation for this caregiver's patient", 404);
    await audit(
      "family.acknowledged_by_caregiver",
      { eventId, code: codeHint(code) },
      { organizationId: link.patient.organizationId, actorId: null },
    );
    return ok({ acknowledged: true });
  }

  // SEC-001: linking a caregiver mints a capability that reads a patient's
  // escalations. Only an authenticated principal of that patient may mint one.
  const gate = await guardWith("care_write");
  if (isRefusal(gate)) return gate;

  const principal = gate;
  const attribution = { organizationId: principal.organizationId, actorId: principal.userId };
  const patient = await scopeFor(principal);
  if (!patient) return fail("No patient profile yet — verify a prescription first");

  const eventIdOk = typeof body.eventId === "string" && EVENT_ID_RE.test(body.eventId);

  // acknowledge an event from the patient's own view
  if (body.action === "acknowledge" && body.eventId) {
    if (!eventIdOk) return fail("Malformed eventId");
    // Scoped by patient: an event id is a cuid, but a cuid from another
    // patient's row must not be writable from this one.
    const updated = await db.escalationEvent.updateMany({
      where: { id: body.eventId, patientId: patient.id },
      data: { acknowledged: true },
    });
    if (updated.count === 0) return fail("No such escalation for this patient", 404);
    await audit("family.acknowledged", { eventId: body.eventId }, attribution);
    return ok({ acknowledged: true });
  }

  // `caregiverName?: string` describes the intent, not the wire: a JSON number
  // or object would reach `.trim()` and answer 500.
  const rawName = typeof body.caregiverName === "string" ? body.caregiverName : "";
  const name = rawName.trim().slice(0, 60);
  if (!name) return fail("caregiverName is required");

  // One row per caregiver, one code per row: the previous version reused the
  // first link and only wrote an audit line, so linking a second relative
  // answered `ok` with a code while the circle list stayed at one name.
  // Per-link codes are also what makes a single caregiver revocable later.
  const link = await db.caregiverLink.create({
    data: {
      patientId: patient.id,
      caregiverName: name,
      relation: (typeof body.relation === "string" ? body.relation : "family").slice(0, 40),
      code: familyCode(),
    },
  });

  await audit("family.linked", { caregiverName: name, code: codeHint(link.code) }, attribution);
  return ok({ joinCode: link.code, caregiverName: name });
}
