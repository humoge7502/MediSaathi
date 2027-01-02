/**
 * Organisation name settings (P5-1).
 *
 * Pins: admin-only org-scoped reads, authenticated-admin updates only, trimmed
 * name validation (required, length, control characters), org isolation, audit
 * attribution and safe 404 for a missing organisation.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-org-settings-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const settings = await import("@/lib/org-settings");
const branches = await import("@/lib/org-branches");
type Principal = import("@/lib/session").Principal;

const ORG_A = "org_settings_a";
const ORG_B = "org_settings_b";
const DUMMY_HASH = "scrypt$32768$8$1$AA==$AA==";

let adminA: { id: string };
let ownerA: { id: string };
let clinicianA: { id: string };
let adminB: { id: string };
let AA: Principal;
let OA: Principal;
let Clin: Principal;
let AB: Principal;

async function cleanup() {
  await db.user.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.branch.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG_A, name: "Settings clinic A" } });
  await db.organization.create({ data: { id: ORG_B, name: "Settings clinic B" } });
  const mk = async (organizationId: string, email: string, role: string) =>
    db.user.create({
      data: { organizationId, email, passwordHash: DUMMY_HASH, role },
      select: { id: true },
    });
  adminA = await mk(ORG_A, "settings.admin.a@example.invalid", "admin");
  ownerA = await mk(ORG_A, "settings.owner.a@example.invalid", "owner");
  clinicianA = await mk(ORG_A, "settings.clinician.a@example.invalid", "clinician");
  adminB = await mk(ORG_B, "settings.admin.b@example.invalid", "admin");
  AA = { organizationId: ORG_A, userId: adminA.id, role: "admin", authenticated: true };
  OA = { organizationId: ORG_A, userId: ownerA.id, role: "owner", authenticated: true };
  Clin = { organizationId: ORG_A, userId: clinicianA.id, role: "clinician", authenticated: true };
  AB = { organizationId: ORG_B, userId: adminB.id, role: "admin", authenticated: true };
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("organisation settings", () => {
  test("reads the caller's own organisation only; non-admin and missing-org callers are refused", async () => {
    expect((await settings.getOrgSettings(AA)).name).toBe("Settings clinic A");
    expect((await settings.getOrgSettings(OA)).name).toBe("Settings clinic A");
    expect((await settings.getOrgSettings(AB)).name).toBe("Settings clinic B");

    const cases: { call: () => Promise<unknown>; status: number }[] = [
      { call: () => settings.getOrgSettings(Clin), status: 403 },
      {
        call: () =>
          settings.getOrgSettings({
            organizationId: "missing-org",
            userId: adminA.id,
            role: "admin",
            authenticated: true,
          }),
        status: 404,
      },
    ];
    for (const { call, status } of cases) {
      const err = await call().catch((e) => e);
      expect(err).toBeInstanceOf(settings.OrgSettingsError);
      expect((err as { status: number }).status).toBe(status);
    }
  });

  test("update trims the name, isolates the other organisation, and records an attributed audit row", async () => {
    const updated = await settings.updateOrgName(OA, { name: "  Settings clinic A renamed  " });
    expect(updated.name).toBe("Settings clinic A renamed");
    expect((await db.organization.findUnique({ where: { id: ORG_A } }))?.name).toBe("Settings clinic A renamed");
    expect((await db.organization.findUnique({ where: { id: ORG_B } }))?.name).toBe("Settings clinic B");

    const auditRow = await db.auditLog.findFirst({
      where: { action: "org.name_updated", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(auditRow?.actorId).toBe(ownerA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      oldName: "Settings clinic A",
      newName: "Settings clinic A renamed",
    });
  });

  test("the dev-open anonymous owner can read but cannot update; non-admins cannot update", async () => {
    const demoOwner = { ...OA, authenticated: false, userId: null };
    expect((await settings.getOrgSettings(demoOwner)).name).toBe("Settings clinic A renamed");
    for (const [principal, expected] of [
      [demoOwner, 401],
      [Clin, 403],
    ] as [Principal, number][]) {
      const err = await settings.updateOrgName(principal, { name: "Should not apply" }).catch((e) => e);
      expect(err).toBeInstanceOf(settings.OrgSettingsError);
      expect((err as { status: number }).status).toBe(expected);
    }
    expect((await db.organization.findUnique({ where: { id: ORG_A } }))?.name).toBe("Settings clinic A renamed");
  });

  test("invalid names are 400 and a missing organisation is 404", async () => {
    for (const name of [undefined, 42, "", "   ", "x".repeat(121), "bad\u0000name", "bad\nname"]) {
      const err = await settings.updateOrgName(AA, { name }).catch((e) => e);
      expect(err).toBeInstanceOf(settings.OrgSettingsError);
      expect((err as { status: number }).status).toBe(400);
    }
    const missing = { organizationId: "missing-org", userId: adminA.id, role: "admin" as const, authenticated: true };
    expect(await settings.getOrgSettings(missing).catch((e) => e)).toBeInstanceOf(settings.OrgSettingsError);
    const updateMissing = await settings.updateOrgName(missing, { name: "X" }).catch((e) => e);
    expect(updateMissing).toBeInstanceOf(settings.OrgSettingsError);
    expect((updateMissing as { status: number }).status).toBe(404);
  });
});

describe("organisation branches", () => {
  test("admin lists and creates only own-organisation branches and audits creation", async () => {
    const created = await branches.createOrgBranch(AA, { name: "  Main clinic  " });
    expect(created.name).toBe("Main clinic");
    expect(created.id).toBeTruthy();
    expect(created.createdAt).toBeTruthy();
    expect(await branches.listOrgBranches(AB)).toEqual([]);
    const listA = await branches.listOrgBranches(OA);
    expect(listA.map((branch) => branch.name)).toEqual(["Main clinic"]);

    const auditRow = await db.auditLog.findFirst({
      where: { action: "org.branch_created", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(auditRow?.actorId).toBe(adminA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({ branchId: created.id, name: "Main clinic" });
  });

  test("duplicate names are refused within an organisation while another organisation may reuse the name", async () => {
    const duplicate = await branches.createOrgBranch(AA, { name: "Main clinic" }).catch((e) => e);
    expect(duplicate).toBeInstanceOf(branches.OrgBranchError);
    expect((duplicate as { status: number }).status).toBe(409);
    const other = await branches.createOrgBranch(AB, { name: "Main clinic" });
    expect(other.name).toBe("Main clinic");
  });

  test("rename is organisation-scoped, refuses duplicate names and audits old/new names", async () => {
    const main = (await branches.listOrgBranches(AA))[0]!;
    const renamed = await branches.renameOrgBranch(OA, { branchId: main.id, name: "  North clinic  " });
    expect(renamed.name).toBe("North clinic");
    await branches.createOrgBranch(AA, { name: "South clinic" });
    const south = (await branches.listOrgBranches(AA)).find((branch) => branch.name === "South clinic")!;
    const duplicate = await branches.renameOrgBranch(AA, { branchId: south.id, name: "North clinic" }).catch((e) => e);
    expect(duplicate).toBeInstanceOf(branches.OrgBranchError);
    expect((duplicate as { status: number }).status).toBe(409);
    const foreign = await branches.renameOrgBranch(AB, { branchId: main.id, name: "Hijack" }).catch((e) => e);
    expect(foreign).toBeInstanceOf(branches.OrgBranchError);
    expect((foreign as { status: number }).status).toBe(404);

    const auditRow = await db.auditLog.findFirst({
      where: { action: "org.branch_renamed", organizationId: ORG_A },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    expect(auditRow?.actorId).toBe(ownerA.id);
    expect(JSON.parse(auditRow!.metaJson)).toEqual({
      branchId: main.id,
      oldName: "Main clinic",
      newName: "North clinic",
    });
  });

  test("invalid names, dev-open anonymous writes, non-admins and missing organisations are refused", async () => {
    for (const name of [undefined, 42, "", "   ", "x".repeat(81), "bad\u0000name", "bad\nname"]) {
      const err = await branches.createOrgBranch(AA, { name }).catch((e) => e);
      expect(err).toBeInstanceOf(branches.OrgBranchError);
      expect((err as { status: number }).status).toBe(400);
    }
    const demoOwner = { ...OA, authenticated: false, userId: null };
    expect(Array.isArray(await branches.listOrgBranches(demoOwner))).toBe(true);
    for (const [principal, expected] of [
      [demoOwner, 401],
      [Clin, 403],
    ] as [Principal, number][]) {
      const err = await branches.createOrgBranch(principal, { name: "No" }).catch((e) => e);
      expect(err).toBeInstanceOf(branches.OrgBranchError);
      expect((err as { status: number }).status).toBe(expected);
    }
    const missing = { organizationId: "missing-org", userId: adminA.id, role: "admin" as const, authenticated: true };
    expect(await branches.listOrgBranches(missing).catch((e) => e)).toBeInstanceOf(branches.OrgBranchError);
    expect(await branches.createOrgBranch(missing, { name: "X" }).catch((e) => e)).toBeInstanceOf(branches.OrgBranchError);
    expect((await branches.renameOrgBranch(AA, { branchId: "", name: "X" }).catch((e) => e)) as { status: number }).toMatchObject({ status: 400 });
    expect((await branches.renameOrgBranch(AA, { branchId: "missing", name: "X" }).catch((e) => e)) as { status: number }).toMatchObject({ status: 404 });
  });
});
