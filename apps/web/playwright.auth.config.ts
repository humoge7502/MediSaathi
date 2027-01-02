import { defineConfig, devices } from "@playwright/test";
import { join } from "node:path";

/**
 * Auth-enforced HTTP-level e2e (e2e-auth/). Separate from playwright.config.ts
 * because that suite deliberately runs with MEDISAATHI_AUTH_DEV_OPEN=1; this
 * one runs the default posture — authentication enforced — on its own port and
 * its own throwaway database (db/e2e-auth.db).
 *
 * Boot: nodes scripts/auth-e2e-server.mjs (db push → seed accounts → start the
 * production standalone build). Requires `bun run build` first (the web-e2e CI
 * job has just run it).
 */
const authDbPath = join(__dirname, "db", "e2e-auth.db");
// The spec's PrismaClient connects to the same file the server uses.
process.env.DATABASE_URL = `file:${authDbPath}`;
process.env.MEDISAATHI_E2E_PASSWORD = process.env.MEDISAATHI_E2E_PASSWORD || "e2e-auth-password-2026";
// Defensive: this config must never inherit a demo opt-out from the caller.
delete process.env.MEDISAATHI_AUTH_DEV_OPEN;

export default defineConfig({
  testDir: "./e2e-auth",
  // The HTTP-only tests finish in seconds; the invitation flow drives a real
  // browser (launch + page load + axe), which measured ~36 s on a local run.
  timeout: 120_000,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3458",
    // APIRequestContext does not send a browser Origin. Every same-origin page
    // mutation does, so give the auth HTTP fixture the equivalent evidence; it
    // reaches the authorization checks instead of stopping at the P3-17 CSRF
    // gate. Per-request headers (the cross-origin rejection case) override it.
    extraHTTPHeaders: { origin: "http://localhost:3458" },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node scripts/auth-e2e-server.mjs",
    env: {
      ...process.env,
      PORT: "3458",
      NODE_ENV: "production",
      MEDISAATHI_RATE_WRITE: "600",
      MEDISAATHI_RATE_READ: "600",
      // The suite logs in many times from one client in a few seconds; keep that
      // test harness above the production T6 default (10 login POSTs/min).
      MEDISAATHI_RATE_LOGIN: "600",
    },
    url: "http://localhost:3458/api/status",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
