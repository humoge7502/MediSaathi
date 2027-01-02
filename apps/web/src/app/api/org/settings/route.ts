import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { getOrgSettings, OrgSettingsError, updateOrgName } from "@/lib/org-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/org/settings — the caller's organisation name (admin only). */
export async function GET() {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  try {
    return ok({ organization: await getOrgSettings(gate) });
  } catch (e) {
    if (e instanceof OrgSettingsError) return fail(e.message, e.status);
    return fail("Could not load organisation settings", 500);
  }
}

/**
 * POST /api/org/settings — change the displayed organisation name.
 * Body: { name }. Capability: admin plus an authenticated actor; always the
 * caller's organisation.
 */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  let body: { name?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    return ok({ organization: await updateOrgName(gate, { name: input.name }) });
  } catch (e) {
    if (e instanceof OrgSettingsError) return fail(e.message, e.status);
    return fail("Could not update organisation settings", 500);
  }
}
