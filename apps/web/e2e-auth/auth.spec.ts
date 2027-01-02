/**
 * HTTP-LEVEL AUTH TESTS (SEC-001 / SEC-009 evidence).
 *
 * Run against the production standalone build with authentication ENFORCED
 * (MEDISAATHI_AUTH_DEV_OPEN unset) on its own port/database:
 *
 *   bunx playwright test --config playwright.auth.config.ts
 *
 * These are the tests docs/SECURITY_TEST_REPORT.md named as missing: real HTTP
 * requests carrying no cookie, a forged cookie, an expired session, a revoked
 * session and a valid session for each role — verifying 401 vs 403 at the
 * network boundary, not through injected GateDeps. The fixture accounts carry
 * no patient data.
 */
import { test, expect, type APIRequestContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";
import { join } from "node:path";

const DB_URL = `file:${join(__dirname, "..", "db", "e2e-auth.db")}`;
const PASSWORD = process.env.MEDISAATHI_E2E_PASSWORD || "e2e-auth-password-2026";
const CHANGED_PASSWORD = "e2e-changed-password-2026";
const RESET_PASSWORD = "e2e-reset-password-2026";
const prisma = new PrismaClient({ datasources: { db: { url: DB_URL } } });

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function userId(email: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error(`fixture user missing: ${email}`);
  return user.id;
}

/** Create a real Session row and return the RAW cookie value. */
async function mintSession(email: string, opts: { expiresAt: Date; revokedAt?: Date | null }): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await prisma.session.create({
    data: {
      userId: await userId(email),
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: opts.expiresAt,
      revokedAt: opts.revokedAt ?? null,
    },
  });
  return token;
}

function cookie(token: string): Record<string, string> {
  return { cookie: `medisaathi_session=${token}` };
}

async function loginWithPassword(request: APIRequestContext, email: string, password: string): Promise<void> {
  const res = await request.post("/api/auth/login", { data: { email, password } });
  expect(res.status()).toBe(200);
}

async function login(request: APIRequestContext, email: string): Promise<void> {
  await loginWithPassword(request, email, PASSWORD);
}

async function sessionCookie(request: APIRequestContext): Promise<string> {
  const { cookies } = await request.storageState();
  const c = cookies.find((x) => x.name === "medisaathi_session");
  if (!c) throw new Error("login did not set medisaathi_session");
  return c.value;
}

test.describe("authentication enforced over HTTP", () => {
  test("public endpoints answer without a session", async ({ request }) => {
    expect((await request.get("/api/status")).status()).toBe(200);
    expect((await request.get("/api/evidence")).status()).toBe(200);
  });

  test("protected read and write routes refuse an anonymous caller with 401", async ({ request }) => {
    for (const path of ["/api/metrics", "/api/queue", "/api/billing/overview"]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(401);
      expect(await res.json(), path).toEqual({ ok: false, error: "authentication required" });
    }
    for (const path of ["/api/doses/action", "/api/verify", "/api/plans", "/api/seed"]) {
      const res = await request.post(path, { data: {} });
      expect(res.status(), path).toBe(401);
    }
  });

  test("a forged session cookie is refused with 401", async ({ request }) => {
    const res = await request.get("/api/metrics", {
      headers: cookie("forged-token-that-is-not-in-the-session-table"),
    });
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ ok: false, error: "authentication required" });
  });

  test("an expired session row is refused with 401", async ({ request }) => {
    const token = await mintSession("viewer@e2e.invalid", {
      expiresAt: new Date(Date.now() - 60_000),
    });
    const res = await request.get("/api/metrics", { headers: cookie(token) });
    expect(res.status()).toBe(401);
  });

  test("a live session works, and revoking the row refuses it with 401", async ({ request }) => {
    const token = await mintSession("viewer@e2e.invalid", {
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    expect((await request.get("/api/metrics", { headers: cookie(token) })).status()).toBe(200);

    await prisma.session.updateMany({
      where: { tokenHash: createHash("sha256").update(token).digest("hex") },
      data: { revokedAt: new Date() },
    });
    expect((await request.get("/api/metrics", { headers: cookie(token) })).status()).toBe(401);
  });

  test("wrong password and unknown email return the same 401 body and are audited without an actor", async ({ request }) => {
    const before = new Date();
    const wrong = await request.post("/api/auth/login", {
      data: { email: "owner@e2e.invalid", password: "definitely-the-wrong-password" },
    });
    const unknown = await request.post("/api/auth/login", {
      data: { email: "nobody@e2e.invalid", password: PASSWORD },
    });
    expect(wrong.status()).toBe(401);
    expect(unknown.status()).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
    expect(await wrong.json()).toEqual({ ok: false, error: "Invalid email or password" });

    const failures = await prisma.auditLog.findMany({
      where: { action: "auth.login_failed", createdAt: { gte: before } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const parsed = failures.map((row) => ({
      row,
      meta: JSON.parse(row.metaJson) as { email?: string; reason?: string },
    }));
    const ownerFailure = parsed.find((f) => f.meta.email === "owner@e2e.invalid");
    const unknownFailure = parsed.find((f) => f.meta.email === "nobody@e2e.invalid");
    expect(ownerFailure?.meta.reason).toBe("invalid_credentials");
    expect(unknownFailure?.meta.reason).toBe("invalid_credentials");
    expect(ownerFailure?.row.actorId).toBeNull();
    expect(unknownFailure?.row.actorId).toBeNull();
    const owner = await prisma.user.findUnique({ where: { email: "owner@e2e.invalid" } });
    expect(ownerFailure?.row.organizationId).toBe(owner?.organizationId);
    expect(unknownFailure?.row.organizationId).toBeNull();
    for (const failure of parsed) {
      expect(failure.row.metaJson).not.toContain(PASSWORD);
      expect(failure.row.metaJson).not.toContain("definitely-the-wrong-password");
    }
  });

  test("a successful login sets an HttpOnly cookie and never echoes the password or token", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      data: { email: "viewer@e2e.invalid", password: PASSWORD },
    });
    expect(res.status()).toBe(200);
    const setCookie = res.headers()["set-cookie"] ?? "";
    expect(setCookie).toMatch(/medisaathi_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    const token = await sessionCookie(request);
    const text = await res.text();
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain(token);
  });

  test("viewer can read but gets 403 on care, clinical and admin writes", async ({ request }) => {
    await login(request, "viewer@e2e.invalid");
    expect((await request.get("/api/metrics")).status()).toBe(200);

    for (const path of ["/api/family", "/api/queue", "/api/verify", "/api/plans", "/api/doses/action", "/api/seed", "/api/staff/users/role", "/api/staff/users/status", "/api/org/branches", "/api/org/branches/staff", "/api/org/branches/patients"]) {
      const res = await request.post(path, { data: {} });
      expect(res.status(), path).toBe(403);
      expect(await res.json(), path).toEqual({ ok: false, error: "forbidden for this role" });
    }
    for (const path of ["/api/billing/overview", "/api/analytics/reviewers", "/api/analytics/reviewers/export", "/api/audit", "/api/audit/export", "/api/ai/failures", "/api/staff/users", "/api/org/settings", "/api/org/branches"]) {
      expect((await request.get(path)).status(), path).toBe(403);
    }
  });

  test("caregiver can reach care writes but not clinical or admin writes", async ({ request }) => {
    await login(request, "caregiver@e2e.invalid");
    // Passes the capability gate, then the handler's own validation/no-patient
    // check answers 400 — proving the gate did not refuse it.
    expect((await request.post("/api/family", { data: {} })).status()).toBe(400);
    expect((await request.post("/api/queue", { data: {} })).status()).toBe(403);
    expect((await request.post("/api/verify", { data: {} })).status()).toBe(403);
    expect((await request.post("/api/seed", { data: {} })).status()).toBe(403);
    expect((await request.get("/api/billing/overview")).status()).toBe(403);
    expect((await request.get("/api/analytics/reviewers")).status()).toBe(403);
    expect((await request.get("/api/analytics/reviewers/export")).status()).toBe(403);
    expect((await request.get("/api/org/branches")).status()).toBe(403);
    expect((await request.post("/api/org/branches/staff", { data: {} })).status()).toBe(403);
    expect((await request.post("/api/org/branches/patients", { data: {} })).status()).toBe(403);
  });

  test("clinician can reach clinical writes but not admin writes", async ({ request }) => {
    await login(request, "clinician@e2e.invalid");
    // 400 from the handler's body validation (not 401/403) = capability passed.
    expect((await request.post("/api/queue", { data: {} })).status()).toBe(400);
    expect((await request.post("/api/seed", { data: {} })).status()).toBe(403);
    expect((await request.get("/api/billing/overview")).status()).toBe(403);
    expect((await request.get("/api/analytics/reviewers")).status()).toBe(403);
    expect((await request.get("/api/analytics/reviewers/export")).status()).toBe(403);
    expect((await request.get("/api/org/branches")).status()).toBe(403);
    expect((await request.post("/api/org/branches/staff", { data: {} })).status()).toBe(403);
    expect((await request.post("/api/org/branches/patients", { data: {} })).status()).toBe(403);
  });

  test("owner can read the admin-only billing overview (payment collection disabled)", async ({ request }) => {
    await login(request, "owner@e2e.invalid");
    const res = await request.get("/api/billing/overview");
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { ok: boolean; data: { organizationId: string; paymentCollection: { enabled: boolean } } };
    expect(body.ok).toBe(true);
    expect(body.data.organizationId).toBe("org_e2e_auth");
    expect(body.data.paymentCollection.enabled).toBe(false);
    const reviewersRes = await request.get("/api/analytics/reviewers?days=abc");
    expect(reviewersRes.status()).toBe(200);
    const reviewersBody = (await reviewersRes.json()) as {
      ok: boolean;
      data: { workload: { organizationId: string; windowDays: number; reviewers: unknown[] } };
    };
    expect(reviewersBody.ok).toBe(true);
    expect(reviewersBody.data.workload.organizationId).toBe("org_e2e_auth");
    expect(reviewersBody.data.workload.windowDays).toBe(30);
    expect(Array.isArray(reviewersBody.data.workload.reviewers)).toBe(true);
    expect((await request.get("/api/analytics/reviewers/export?days=30")).status()).toBe(200);
    expect((await request.get("/api/org/branches")).status()).toBe(200);
    // Admin gate passes; the handler's own body validation answers 400.
    expect((await request.post("/api/org/branches/staff", { data: {} })).status()).toBe(400);
    expect((await request.post("/api/org/branches/patients", { data: {} })).status()).toBe(400);
    expect((await request.get("/api/audit")).status()).toBe(200);
    const exportRes = await request.get("/api/audit/export");
    expect(exportRes.status()).toBe(200);
    expect(exportRes.headers()["content-disposition"] ?? "").toContain("audit-org_e2e_auth.json");
    expect((await request.get("/api/ai/failures")).status()).toBe(200);
    const patientName = `E2E Patient ${Date.now()}`;
    const createdPatient = await request.post("/api/patients", {
      data: { name: patientName, ageYears: 44, sex: "female", contexts: ["pregnancy"] },
    });
    expect(createdPatient.status()).toBe(200);
    const createdBody = (await createdPatient.json()) as { data: { patient: { id: string } } };
    const selected = await request.post("/api/patients/select", {
      data: { patientId: createdBody.data.patient.id },
    });
    expect(selected.status()).toBe(200);
    const list = await request.get("/api/patients");
    expect(list.status()).toBe(200);
    const listBody = (await list.json()) as {
      data: { activePatientId: string; patients: { id: string; name: string; active: boolean }[] };
    };
    expect(listBody.data.activePatientId).toBe(createdBody.data.patient.id);
    expect(
      listBody.data.patients.some(
        (p) => p.id === createdBody.data.patient.id && p.name === patientName && p.active,
      ),
    ).toBe(true);
    const plans = await request.get("/api/plans");
    expect(plans.status()).toBe(200);
    const plansBody = (await plans.json()) as { data: { patient: { id: string; name: string } | null } };
    expect(plansBody.data.patient?.name).toBe(patientName);

    const staffEmail = `staff-${Date.now()}@e2e.invalid`;
    const tempStaff = await prisma.user.create({
      data: {
        organizationId: "org_e2e_auth",
        email: staffEmail,
        passwordHash: "scrypt$32768$8$1$AA==$AA==",
        role: "viewer",
      },
      select: { id: true },
    });
    try {
      const staffList = await request.get("/api/staff/users");
      expect(staffList.status()).toBe(200);
      const staffBody = (await staffList.json()) as {
        data: { canManage: boolean; staff: { id: string; role: string; disabledAt: string | null }[] };
      };
      expect(staffBody.data.canManage).toBe(true);
      expect(
        staffBody.data.staff.some(
          (m) => m.id === tempStaff.id && m.role === "viewer" && m.disabledAt === null,
        ),
      ).toBe(true);

      const changed = await request.post("/api/staff/users/role", {
        data: { userId: tempStaff.id, role: "clinician" },
      });
      expect(changed.status()).toBe(200);
      const changedBody = (await changed.json()) as { data: { member: { role: string } } };
      expect(changedBody.data.member.role).toBe("clinician");

      const deactivated = await request.post("/api/staff/users/status", {
        data: { userId: tempStaff.id, disabled: true },
      });
      expect(deactivated.status()).toBe(200);
      const deactivatedBody = (await deactivated.json()) as { data: { member: { disabledAt: string | null } } };
      expect(deactivatedBody.data.member.disabledAt).not.toBeNull();

      const owner = await prisma.user.findUnique({ where: { email: "owner@e2e.invalid" }, select: { id: true } });
      const selfDeactivate = await request.post("/api/staff/users/status", {
        data: { userId: owner!.id, disabled: true },
      });
      expect(selfDeactivate.status()).toBe(409);
    } finally {
      await prisma.user.delete({ where: { id: tempStaff.id } }).catch(() => undefined);
    }

    const altToken = await mintSession("owner@e2e.invalid", {
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    const altRow = await prisma.session.findUnique({
      where: { tokenHash: createHash("sha256").update(altToken).digest("hex") },
      select: { id: true },
    });
    expect(altRow).not.toBeNull();
    const listSessions = await request.get("/api/account/sessions");
    expect(listSessions.status()).toBe(200);
    const sessionsBody = (await listSessions.json()) as {
      data: { sessions: { id: string; current: boolean }[] };
    };
    expect(sessionsBody.data.sessions.some((s) => s.id === altRow!.id && !s.current)).toBe(true);
    expect(sessionsBody.data.sessions.some((s) => s.current)).toBe(true);
    expect(JSON.stringify(sessionsBody)).not.toContain("tokenHash");

    const revokeOne = await request.post("/api/account/sessions/revoke", {
      data: { sessionId: altRow!.id },
    });
    expect(revokeOne.status()).toBe(200);
    expect((await request.get("/api/metrics", { headers: cookie(altToken) })).status()).toBe(401);

    const alt2 = await mintSession("owner@e2e.invalid", {
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    const alt3 = await mintSession("owner@e2e.invalid", {
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    const revokeOthers = await request.post("/api/account/sessions/revoke", {
      data: { allOthers: true },
    });
    expect(revokeOthers.status()).toBe(200);
    const revokeOthersBody = (await revokeOthers.json()) as { data: { revoked: number } };
    expect(revokeOthersBody.data.revoked).toBeGreaterThanOrEqual(2);
    expect((await request.get("/api/metrics", { headers: cookie(alt2) })).status()).toBe(401);
    expect((await request.get("/api/metrics", { headers: cookie(alt3) })).status()).toBe(401);
    expect((await request.get("/api/metrics")).status()).toBe(200);

    const currentToken = await sessionCookie(request);
    const currentRow = await prisma.session.findUnique({
      where: { tokenHash: createHash("sha256").update(currentToken).digest("hex") },
      select: { id: true },
    });
    const currentRevoke = await request.post("/api/account/sessions/revoke", {
      data: { sessionId: currentRow!.id },
    });
    expect(currentRevoke.status()).toBe(409);

    const originalOrg = await prisma.organization.findUnique({
      where: { id: "org_e2e_auth" },
      select: { name: true },
    });
    const settingsRes = await request.get("/api/org/settings");
    expect(settingsRes.status()).toBe(200);
    const settingsBody = (await settingsRes.json()) as {
      data: { organization: { id: string; name: string } };
    };
    expect(settingsBody.data.organization.id).toBe("org_e2e_auth");
    expect(settingsBody.data.organization.name).toBe(originalOrg!.name);
    const renamedOrg = await request.post("/api/org/settings", { data: { name: "Auth e2e clinic renamed" } });
    expect(renamedOrg.status()).toBe(200);
    const renamedBody = (await renamedOrg.json()) as { data: { organization: { name: string } } };
    expect(renamedBody.data.organization.name).toBe("Auth e2e clinic renamed");
    const restoredOrg = await request.post("/api/org/settings", { data: { name: originalOrg!.name } });
    expect(restoredOrg.status()).toBe(200);
  });

  test("self-service organisation registration creates an owner session scoped to the new organisation", async ({ request }) => {
    const email = `founder.${Date.now()}@e2e.invalid`;
    const res = await request.post("/api/auth/register", {
      data: { organizationName: "Register e2e clinic", email, password: PASSWORD },
    });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data: { user: { email: string; role: string }; organizationId: string };
    };
    expect(body.ok).toBe(true);
    expect(body.data.user.email).toBe(email);
    expect(body.data.user.role).toBe("owner");
    expect(body.data.organizationId).not.toBe("org_e2e_auth");
    expect(await sessionCookie(request)).toBeTruthy();

    // The new session belongs to the new organisation only: the staff directory
    // lists exactly the new owner, not the fixture organisation's accounts.
    const staff = await request.get("/api/staff/users");
    expect(staff.status()).toBe(200);
    const staffBody = (await staff.json()) as {
      ok: boolean;
      data: { staff: { email: string; role: string }[] };
    };
    expect(staffBody.data.staff).toHaveLength(1);
    expect(staffBody.data.staff[0].email).toBe(email);
    expect(staffBody.data.staff[0].role).toBe("owner");

    // A second registration with the same email is refused.
    const again = await request.post("/api/auth/register", {
      data: { organizationName: "Register e2e clinic two", email, password: PASSWORD },
    });
    expect(again.status()).toBe(409);
  });

  test("logout revokes the session server-side (old cookie refused)", async ({ request }) => {
    await login(request, "owner@e2e.invalid");
    const token = await sessionCookie(request);
    expect((await request.get("/api/metrics")).status()).toBe(200);
    expect((await request.post("/api/auth/logout")).status()).toBe(200);
    // The cookie is cleared in the jar AND the row is revoked: replaying the
    // old raw token explicitly must still be refused.
    const replay = await request.get("/api/metrics", { headers: cookie(token) });
    expect(replay.status()).toBe(401);
  });

  test("a cross-origin mutation is rejected by the proxy before the handler", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      headers: { origin: "https://evil.example" },
      data: { email: "owner@e2e.invalid", password: PASSWORD },
    });
    expect(res.status()).toBe(403);
    expect((await res.json()) as Record<string, unknown>).toEqual({
      ok: false,
      error: "cross-origin mutation rejected",
    });
  });

  test("password change requires the current password and revokes the old session and password", async ({ request }) => {
    await login(request, "change@e2e.invalid");
    const oldToken = await sessionCookie(request);

    const wrong = await request.post("/api/account/password", {
      data: { currentPassword: "not-the-current-password", newPassword: CHANGED_PASSWORD },
    });
    expect(wrong.status()).toBe(400);
    expect((await request.get("/api/metrics")).status()).toBe(200);

    const changed = await request.post("/api/account/password", {
      data: { currentPassword: PASSWORD, newPassword: CHANGED_PASSWORD },
    });
    expect(changed.status()).toBe(200);
    expect(await changed.json()).toEqual({ ok: true, data: { changed: true, signedOut: true } });
    expect((await request.get("/api/metrics", { headers: cookie(oldToken) })).status()).toBe(401);
    expect((await request.post("/api/auth/login", {
      data: { email: "change@e2e.invalid", password: PASSWORD },
    })).status()).toBe(401);
    await loginWithPassword(request, "change@e2e.invalid", CHANGED_PASSWORD);
  });

  test("an owner-issued reset is accepted publicly, revokes sessions, and replaces the password", async ({ request }) => {
    const resetUser = await prisma.user.findUnique({ where: { email: "reset@e2e.invalid" } });
    expect(resetUser).not.toBeNull();
    const oldToken = await mintSession("reset@e2e.invalid", { expiresAt: new Date(Date.now() + 3_600_000) });
    await login(request, "owner@e2e.invalid");

    const issued = await request.post("/api/staff/password-resets", {
      data: { email: "reset@e2e.invalid" },
    });
    expect(issued.status()).toBe(200);
    const issuedBody = (await issued.json()) as { data: { token: string } };
    expect(issuedBody.data.token.length).toBeGreaterThanOrEqual(32);
    // Issuance revokes the target's existing sessions immediately.
    expect((await request.get("/api/metrics", { headers: cookie(oldToken) })).status()).toBe(401);

    const accepted = await request.post("/api/auth/reset-password", {
      data: { token: issuedBody.data.token, password: RESET_PASSWORD },
    });
    expect(accepted.status()).toBe(200);
    expect(await accepted.json()).toEqual({ ok: true, data: { reset: true } });
    expect((await request.post("/api/auth/login", {
      data: { email: "reset@e2e.invalid", password: PASSWORD },
    })).status()).toBe(401);
    await loginWithPassword(request, "reset@e2e.invalid", RESET_PASSWORD);
    // Single use: the same token cannot set another password.
    expect((await request.post("/api/auth/reset-password", {
      data: { token: issuedBody.data.token, password: CHANGED_PASSWORD },
    })).status()).toBe(409);
  });

  test("login page signs in through the browser and opens the Account tab", async ({ page }) => {
    await page.goto("/login?next=%2F%3Ftask%3Daccount");
    await expect(page.getByRole("heading", { name: "Sign in to Vaidya" })).toBeVisible();
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious).toEqual([]);
    await page.getByLabel("Email").fill("owner@e2e.invalid");
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Vaidya workspace" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Change password" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Active sessions" })).toBeVisible();
    await expect(page.getByText("Current session", { exact: true })).toBeVisible();
  });

  test("public reset page accepts a token and the login page signs in with the new password", async ({
    page,
    request,
  }) => {
    await login(request, "owner@e2e.invalid");
    const issued = await request.post("/api/staff/password-resets", {
      data: { email: "reset@e2e.invalid" },
    });
    expect(issued.status()).toBe(200);
    const token = ((await issued.json()) as { data: { token: string } }).data.token;
    const uiPassword = "e2e-ui-reset-password-2026";

    await page.goto(`/reset/${token}`);
    await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious).toEqual([]);
    await page.getByLabel("New password", { exact: true }).fill(uiPassword);
    await page.getByLabel("Confirm new password").fill(uiPassword);
    await page.getByRole("button", { name: "Reset password" }).click();
    await expect(page.getByText("Password reset. Sign in with your new password.")).toBeVisible();
    await page.getByRole("link", { name: "Sign in →" }).click();
    await page.getByLabel("Email").fill("reset@e2e.invalid");
    await page.getByLabel("Password", { exact: true }).fill(uiPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Every medicine");
    await page.getByRole("button", { name: /Launch the live product/i }).click();
    await expect(page.getByRole("heading", { name: "Vaidya workspace" })).toBeVisible();
    await page.getByRole("button", { name: "Account", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Change password" })).toBeVisible();
  });

  test("an owner invites a clinician; the invite page accepts the token and signs the new user in", async ({
    page,
    request,
  }) => {
    await login(request, "owner@e2e.invalid");
    const email = `invitee.${Date.now()}@e2e.invalid`;
    const created = await request.post("/api/staff/invitations", { data: { email, role: "clinician" } });
    expect(created.status()).toBe(200);
    const createdBody = (await created.json()) as { data: { token: string } };
    const token = createdBody.data.token;
    let createdUserId = "";
    try {
      await page.goto(`/invite/${token}`);
      await expect(page.getByRole("heading", { name: /Join your clinic on Vaidya/i })).toBeVisible();

      // axe on the public invite page, before the form is filled.
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      if (serious.length > 0) {
        console.log(
          "axe violations (invite page):",
          JSON.stringify(
            serious.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 5).map((n) => n.target) })),
            null,
            2,
          ),
        );
      }
      expect(serious).toEqual([]);

      await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
      await page.getByLabel("Confirm password").fill(PASSWORD);
      await page.getByRole("button", { name: "Accept invitation" }).click();
      await expect(page.getByText("Invitation accepted. You are signed in.")).toBeVisible();
      await expect(page.getByText("Your account is ready. Open the workspace to start.")).toBeVisible();

      // The accept-invite route set a session cookie: this browser context now
      // gets 200 from the auth-enforced API.
      expect((await page.request.get("/api/metrics")).status()).toBe(200);

      const user = await prisma.user.findUnique({ where: { email } });
      expect(user).not.toBeNull();
      createdUserId = user!.id;
      expect(user!.organizationId).toBe("org_e2e_auth");
      expect(user!.role).toBe("clinician");
    } finally {
      if (createdUserId) await prisma.session.deleteMany({ where: { userId: createdUserId } });
      await prisma.staffInvitation.deleteMany({ where: { organizationId: "org_e2e_auth", email } });
      if (createdUserId) await prisma.user.deleteMany({ where: { id: createdUserId } });
    }
  });
});
