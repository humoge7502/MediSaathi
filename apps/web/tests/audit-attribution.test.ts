/**
 * Audit attribution across the guarded routes (SEC-009 groundwork).
 *
 * `POST /api/queue` attribution is covered in `queue-review.test.ts`; this file
 * drives three other routes directly (verify, reminders, family) and asserts
 * the audit rows they write name the organisation. The demo/api-direct context
 * has no authenticated user (principal.userId null), so actorId is null there —
 * the honest "no authenticated actor" value, never a guessed id. Service-level
 * tests in `queue-review.test.ts` prove actorId is filled for an authenticated
 * principal.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { servedPatient } from "./helpers/fixtures";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-audit-attribution-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

let scope: { id: string };

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  scope = await servedPatient();
}, 120_000);

const { db } = await import("@/lib/db");

function jsonReq(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

afterAll(async () => {
  // Remove audit rows this file created (actions are namespaced by test text or
  // are the newest rows for these actions). Other suites share the database.
  const mine = await db.prescription.findMany({
    where: { rawText: { contains: "Audit attribution" } },
    select: { id: true },
  });
  const ids = mine.map((p) => p.id);
  if (ids.length) {
    await db.confirmQueueItem.deleteMany({ where: { prescriptionId: { in: ids } } });
    await db.queueTransition.deleteMany({ where: { prescriptionId: { in: ids } } });
    await db.prescription.deleteMany({ where: { id: { in: ids } } });
  }
  await db.caregiverLink.deleteMany({ where: { caregiverName: "Audit attribution relative" } });
  // Restore the reminder lead time this file changed (default is 10 minutes).
  await db.reminderSetting.updateMany({ where: { patientId: scope.id }, data: { leadMinutes: 10 } });
});

describe("guarded routes write org-attributed audit rows", () => {
  test("POST /api/verify writes verify.run with organizationId and null actorId in the demo context", async () => {
    const { POST } = await import("@/app/api/verify/route");
    const res = await POST(
      jsonReq("http://localhost/api/verify", {
        text: "Audit attribution check: Warf 5 mg OD 30 days\nEcosprin 75 mg OD 30 days",
        contexts: [],
      }) as never,
    );
    expect(res.status).toBe(200);
    const row = await db.auditLog.findFirst({ where: { action: "verify.run" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    expect(row).not.toBeNull();
    expect(row!.organizationId).toBe("org_demo");
    expect(row!.actorId).toBeNull();
    const meta = JSON.parse(row!.metaJson) as { verdict?: string };
    expect(typeof meta.verdict).toBe("string");
  });

  test("POST /api/reminders writes reminders.updated with organizationId", async () => {
    const { POST } = await import("@/app/api/reminders/route");
    const res = await POST(
      jsonReq("http://localhost/api/reminders", { leadMinutes: 17 }) as never,
    );
    expect(res.status).toBe(200);
    const rows = await db.auditLog.findMany({ where: { action: "reminders.updated" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    const row = rows.find((r) => r.metaJson.includes('"leadMinutes":17'));
    expect(row).toBeDefined();
    expect(row!.organizationId).toBe("org_demo");
    expect(row!.actorId).toBeNull();
  });

  test("POST /api/family (link) writes family.linked with organizationId", async () => {
    const { POST } = await import("@/app/api/family/route");
    const res = await POST(
      jsonReq("http://localhost/api/family", {
        caregiverName: "Audit attribution relative",
        relation: "sibling",
      }) as never,
    );
    expect(res.status).toBe(200);
    const row = await db.auditLog.findFirst({ where: { action: "family.linked" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    expect(row).not.toBeNull();
    expect(row!.organizationId).toBe("org_demo");
    expect(row!.actorId).toBeNull();
    expect(row!.metaJson).toContain("Audit attribution relative");
    // The join code itself is only ever stored as a hint, never in the audit row.
    const link = await db.caregiverLink.findFirst({ where: { caregiverName: "Audit attribution relative" } });
    expect(link).not.toBeNull();
    expect(row!.metaJson).not.toContain(link!.code);
  });
});
