import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import {
  enqueueCaregiverNotification,
  listNotifications,
  NotificationError,
} from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/notifications?patientId=… — the patient's notification outbox rows
 * with counts and `deliveryEnabled: false` (nothing is sent; P5-31).
 */
export async function GET(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  try {
    const patientId = new URL(req.url).searchParams.get("patientId");
    const result = await listNotifications(gate, { patientId });
    return ok({ ...result });
  } catch (e) {
    if (e instanceof NotificationError) return fail(e.message, e.status);
    return fail("Notifications unavailable", 503);
  }
}

/**
 * POST /api/notifications — evaluate the caregiver-notification consent gate
 * and record the outcome. Body: { patientId, kind?, caregiverLinkId? }.
 * Nothing is delivered: the response says `delivered: false`.
 */
export async function POST(req: Request) {
  const gate = await guardWith("clinical_write");
  if (isRefusal(gate)) return gate;
  let body: { patientId?: unknown; kind?: unknown; caregiverLinkId?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const result = await enqueueCaregiverNotification(gate, input);
    return ok({ ...result });
  } catch (e) {
    if (e instanceof NotificationError) return fail(e.message, e.status);
    return fail("Could not record the notification", 503);
  }
}
