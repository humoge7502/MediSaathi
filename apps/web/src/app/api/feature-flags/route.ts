import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import { FeatureFlagError, listFeatureFlags, setFeatureFlag } from "@/lib/feature-flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/feature-flags — admin-only list of the catalogue with effective values. */
export async function GET() {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  try {
    const { flags } = await listFeatureFlags(gate);
    return ok({ flags });
  } catch (e) {
    if (e instanceof FeatureFlagError) return fail(e.message, e.status);
    return fail("Feature flags unavailable", 503);
  }
}

/** POST /api/feature-flags — admin-only; body { key, enabled }. */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  let body: { key?: unknown; enabled?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    const { flag } = await setFeatureFlag(gate, input);
    return ok({ flag });
  } catch (e) {
    if (e instanceof FeatureFlagError) return fail(e.message, e.status);
    return fail("Could not update the feature flag", 503);
  }
}
