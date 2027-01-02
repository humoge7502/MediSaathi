import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { getOnboardingStatus } from "@/lib/onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/onboarding — the getting-started checklist for the caller's
 * organisation, derived from row counts (branch, colleague, patient, consent,
 * verification). Capability: read. Aggregate counts only.
 */
export async function GET() {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;
  try {
    return ok(await getOnboardingStatus(gate));
  } catch {
    return fail("Onboarding checklist unavailable", 503);
  }
}
