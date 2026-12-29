/**
 * Admin audit inspection/export and AI-failure read API (SEC-009 groundwork).
 * Drives the service against a temp Prisma DB and the route handlers in the
 * dev-open demo org, pinning: org scoping, admin-only access, exact action
 * filtering, limit clamps, corrupt-meta tolerance, and export truncation.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-audit-query-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const audit = await import("@/lib/audit-query");
const auditRoute = await import("@/app/api/audit/route");
const exportRoute = await import("@/app/api/audit/export/route");
const aiRoute = await import("@/app/api/ai/failures/route");
type Principal = import("@/lib/session").Principal;

const ORG_A = "org_audit_query_a";
const ORG_B = "org_audit_query_b";
const ORG_DEMO = "org_demo";
const BASE = Date.parse("2026-01-01T00:00:00.000Z");

let adminAId = "";
let adminBId = "";
let clinicianAId = "";
const auditIds: string[] = [];
const aiIds: string[] = [];

async function addAudit(
  organizationId: string | null,
  actorId: string | null,
  action: string,
  metaJson: string,
  offsetMs: number,
) {
  const row = await db.auditLog.create({
    data: { organizationId, actorId, action, metaJson, createdAt: new Date(BASE + offsetMs) },
  });
  auditIds.push(row.id);
  return row;
}

let A: Principal;
let Clin: Principal;

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await db.organization.create({ data: { id: ORG_A, name: "Audit A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Audit B" } });
  const adminA = await db.user.create({
    data: { organizationId: ORG_A, email: "audit.admin.a@example.invalid", passwordHash: "x", role: "admin" },
    select: { id: true },
  });
  const adminB = await db.user.create({
    data: { organizationId: ORG_B, email: "audit.admin.b@example.invalid", passwordHash: "x", role: "admin" },
    select: { id: true },
  });
  const clinicianA = await db.user.create({
    data: { organizationId: ORG_A, email: "audit.clinician.a@example.invalid", passwordHash: "x", role: "clinician" },
    select: { id: true },
  });
  adminAId = adminA.id;
  adminBId = adminB.id;
  clinicianAId = clinicianA.id;
  A = { organizationId: ORG_A, userId: adminAId, role: "admin", authenticated: true };
  Clin = { organizationId: ORG_A, userId: clinicianAId, role: "clinician", authenticated: true };

  await addAudit(ORG_A, adminAId, "verify.run", JSON.stringify({ verdict: "pass" }), 1_000);
  await addAudit(ORG_A, adminAId, "auth.login", "not-json", 2_000);
  await addAudit(ORG_A, null, "auth.password_changed", "{}", 3_000);
  await addAudit(ORG_B, adminBId, "verify.run", "{}", 4_000);
  await addAudit(null, null, "system.boot", "{}", 5_000);
  // Current timestamp: other test files write newer org_demo audit rows to the
  // shared suite database; a fixed January date would fall outside the route
  // test's `limit=10` window when the whole suite runs.
  await addAudit(ORG_DEMO, null, "test.route_audit", JSON.stringify({ route: true }), Date.now() - BASE + 60_000);

  const demoFailure = await db.aiFailureEvent.create({
    data: { organizationId: ORG_DEMO, stage: "copilot", provider: "zai", errorName: "Error", latencyMs: 12 },
  });
  aiIds.push(demoFailure.id);
  const otherFailure = await db.aiFailureEvent.create({
    data: { organizationId: ORG_B, stage: "copilot", provider: "zai", errorName: "Error", latencyMs: 99 },
  });
  aiIds.push(otherFailure.id);
}, 120_000);

afterAll(async () => {
  await db.auditLog.deleteMany({ where: { id: { in: auditIds } } });
  await db.aiFailureEvent.deleteMany({ where: { id: { in: aiIds } } });
  await db.user.deleteMany({ where: { id: { in: [adminAId, adminBId, clinicianAId] } } });
  await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
});

describe("audit list service", () => {
  test("returns only the caller's organisation, newest first, with corrupt metadata flagged", async () => {
    const events = await audit.listAuditEvents(A);
    expect(events.map((e) => e.action)).toEqual(["auth.password_changed", "auth.login", "verify.run"]);
    expect(events.every((e) => e.organizationId === ORG_A)).toBe(true);
    const login = events.find((e) => e.action === "auth.login")!;
    expect(login.meta).toBeNull();
    expect(login.metaUnreadable).toBe(true);
    const verify = events.find((e) => e.action === "verify.run")!;
    expect(verify.meta).toEqual({ verdict: "pass" });
    expect(verify.metaUnreadable).toBe(false);
  });

  test("filters by exact action; invalid action filters are 400", async () => {
    const events = await audit.listAuditEvents(A, { action: "auth.login" });
    expect(events.length).toBe(1);
    expect(events[0].action).toBe("auth.login");
    const err = await audit.listAuditEvents(A, { action: "bad action" }).catch((e) => e);
    expect(err).toBeInstanceOf(audit.AuditQueryError);
    expect(err.status).toBe(400);
  });

  test("non-admin roles are refused (403)", async () => {
    const err = await audit.listAuditEvents(Clin).catch((e) => e);
    expect(err).toBeInstanceOf(audit.AuditQueryError);
    expect(err.status).toBe(403);
  });

  test("limit clamps and query parsing are deterministic", () => {
    expect(audit.normalizeAuditLimit(undefined)).toBe(50);
    expect(audit.normalizeAuditLimit("abc")).toBe(50);
    expect(audit.normalizeAuditLimit(0)).toBe(1);
    expect(audit.normalizeAuditLimit(9999)).toBe(200);
    expect(audit.parseAuditQuery(new URLSearchParams("limit=9999"))).toEqual({ limit: 200, action: null });
    expect(audit.parseAuditQuery(new URLSearchParams("action=auth.login"))).toEqual({
      limit: 50,
      action: "auth.login",
    });
    expect(() => audit.parseAuditQuery(new URLSearchParams("action=bad%20action"))).toThrow(audit.AuditQueryError);
  });

  test("export is org-scoped and reports truncation honestly", async () => {
    const all = await audit.exportAuditEvents(A);
    expect(all.organizationId).toBe(ORG_A);
    expect(all.count).toBe(3);
    expect(all.truncated).toBe(false);
    expect(all.events.every((e) => e.organizationId === ORG_A)).toBe(true);
    expect(Number.isNaN(Date.parse(all.generatedAt))).toBe(false);

    const one = await audit.exportAuditEvents(A, { limit: 1 });
    expect(one.count).toBe(1);
    expect(one.truncated).toBe(true);
    expect(one.events[0].action).toBe("auth.password_changed");

    const login = await audit.exportAuditEvents(A, { action: "auth.login" });
    expect(login.count).toBe(1);
    expect(login.events[0].action).toBe("auth.login");
  });
});

describe("route wiring", () => {
  test("audit list/export and AI failures answer for the dev-open demo org only", async () => {
    const listRes = await auditRoute.GET(new Request("http://localhost/api/audit?limit=10"));
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      ok: boolean;
      data: { events: { action: string; organizationId: string }[] };
    };
    expect(listBody.ok).toBe(true);
    expect(listBody.data.events.some((e) => e.action === "test.route_audit")).toBe(true);
    expect(listBody.data.events.every((e) => e.organizationId === ORG_DEMO)).toBe(true);

    const badRes = await auditRoute.GET(new Request("http://localhost/api/audit?action=bad%20action"));
    expect(badRes.status).toBe(400);

    const exportRes = await exportRoute.GET(new Request("http://localhost/api/audit/export"));
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("content-disposition") ?? "").toContain("audit-org_demo.json");
    expect(exportRes.headers.get("content-type") ?? "").toContain("application/json");
    const exportBody = (await exportRes.json()) as {
      ok: boolean;
      data: { organizationId: string; count: number; truncated: boolean; events: { action: string }[] };
    };
    expect(exportBody.ok).toBe(true);
    expect(exportBody.data.organizationId).toBe(ORG_DEMO);
    expect(exportBody.data.events.some((e) => e.action === "test.route_audit")).toBe(true);
    const exportedAudit = await db.auditLog.findFirst({
      where: { action: "audit.exported", organizationId: ORG_DEMO },
      orderBy: { createdAt: "desc" },
    });
    expect(exportedAudit).not.toBeNull();
    expect(exportedAudit!.actorId).toBeNull();
    expect(JSON.parse(exportedAudit!.metaJson)).toMatchObject({
      count: exportBody.data.count,
      truncated: exportBody.data.truncated,
      actionFilter: null,
    });

    const aiRes = await aiRoute.GET(new Request("http://localhost/api/ai/failures?limit=10"));
    expect(aiRes.status).toBe(200);
    const aiBody = (await aiRes.json()) as {
      ok: boolean;
      data: { failures: { organizationId: string | null; latencyMs: number }[] };
    };
    expect(aiBody.ok).toBe(true);
    expect(aiBody.data.failures.some((f) => f.organizationId === ORG_DEMO)).toBe(true);
    expect(aiBody.data.failures.some((f) => f.organizationId === ORG_B)).toBe(false);
  });
});
