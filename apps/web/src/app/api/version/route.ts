import { ok } from "@/lib/api-helpers";
import { WEB_API_VERSION } from "@/lib/api-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/version — the web API version contract (P5-25, docs/API_VERSIONING.md).
 * A client can pin the version it was written against and detect a change.
 */
export async function GET() {
  return ok({ apiVersion: WEB_API_VERSION, tier: "web" });
}
