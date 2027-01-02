import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/status — liveness and readiness for a load balancer (SEC-008).
 *
 * DELIBERATELY PATIENT-FREE. A probe endpoint that reads the database is a probe
 * endpoint that fails under load, and a load balancer that removes every node
 * under load is an outage amplifier. This answers "is this process serving
 * HTTP"; database reachability belongs to a separate readiness check with its
 * own, much lower, polling frequency.
 *
 * It reports whether authentication is enforced without leaking any
 * configuration value: a boolean, not the flag, and no version string that
 * would tell an attacker which build to target.
 */
export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      status: "serving",
      authEnforced: process.env.MEDISAATHI_AUTH_DEV_OPEN !== "1",
    },
    { headers: { "cache-control": "no-store" } },
  );
}
