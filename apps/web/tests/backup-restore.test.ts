/**
 * Restore drill on the real Prisma web schema (P7-5).
 *
 * The Python utility's unit tests use tiny hand-built SQLite tables. This test
 * bootstraps the actual Prisma schema, seeds synthetic family/medication/audit
 * records, then proves the restore drill compares schema, row counts, table
 * data and foreign keys, and that a restored copy remains readable through the
 * product's Prisma client.
 *
 * Synthetic rows only. This is an engineering drill, not a recovery test against
 * production data, and it does not cover scheduling, off-host storage,
 * encryption at rest, retention or an RPO/RTO decision.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-restore-drill-test-"));
const dbFile = join(dbDir, "test.db");
const dbUrl = `file:${dbFile}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(30_000);

const { db } = await import("@/lib/db");

// tests/ -> web/ -> apps/ -> repository root
const REPO_DIR = join(__dirname, "../../..");
const TOOL = join(REPO_DIR, "tools", "backup_sqlite.py");
const ORG = "org_restore_drill_test";
const PATIENT = "patient_restore_drill_test";
const PRESCRIPTION = "rx_restore_drill_test";
const AUDIT = "audit_restore_drill_test";
const CHAIN = `restore-drill-${ORG}`;
const SEEDED_AT = new Date("2026-01-02T03:04:05.000Z");
const SEEDED_HASH = "a".repeat(64);

function pythonCommand(): string {
  const candidates = [
    process.env.MEDISAATHI_PYTHON,
    process.platform === "win32" ? "python" : "python3",
    "python3",
    "python",
  ].filter((candidate): candidate is string => Boolean(candidate));
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ["--version"], { encoding: "utf8" });
    if (probe.status === 0) return candidate;
  }
  throw new Error("backup-restore drill needs Python 3 for the stdlib-only backup tool");
}

const PYTHON = pythonCommand();

function runTool(args: string[]): string {
  const result = spawnSync(PYTHON, [TOOL, ...args], {
    cwd: REPO_DIR,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `backup_sqlite.py ${args.join(" ")} failed (status ${result.status}): ` +
        `${result.stderr || result.stdout}`,
    );
  }
  return result.stdout ?? "";
}

async function cleanup() {
  await db.auditLog.deleteMany({ where: { organizationId: ORG } });
  await db.auditChainHead.deleteMany({ where: { chainId: CHAIN } });
  await db.prescription.deleteMany({ where: { patientId: PATIENT } });
  await db.patient.deleteMany({ where: { id: PATIENT } });
  await db.organization.deleteMany({ where: { id: ORG } });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
  await db.organization.create({ data: { id: ORG, name: "Restore drill test clinic" } });
  await db.patient.create({
    data: {
      id: PATIENT,
      organizationId: ORG,
      name: "Restore drill synthetic patient",
      ageYears: 42,
      sex: "female",
      contexts: "pregnancy",
    },
  });
  await db.prescription.create({
    data: {
      id: PRESCRIPTION,
      rawText: "Synthetic prescription for restore drill",
      verdict: "confirm_queue",
      confidence: 0.42,
      extractionJson: JSON.stringify({ synthetic: true, items: [] }),
      findingsJson: JSON.stringify([{ code: "RESTORE_DRILL_SYNTHETIC" }]),
      engineSnapshot: "restore-drill-test",
      contextsJson: JSON.stringify(["pregnancy"]),
      thresholdSetId: "restore-drill-test",
      prescriptionFused: 0.42,
      regimenJson: "{}",
      createdAt: SEEDED_AT,
      patientId: PATIENT,
      claimedAt: SEEDED_AT,
    },
  });
  await db.auditLog.create({
    data: {
      id: AUDIT,
      organizationId: ORG,
      action: "restore.drill_seed",
      metaJson: JSON.stringify({ synthetic: true }),
      createdAt: SEEDED_AT,
      chainId: CHAIN,
      seq: 1,
      prevHash: "0".repeat(64),
      entryHash: SEEDED_HASH,
    },
  });
  await db.auditChainHead.create({
    data: { chainId: CHAIN, seq: 1, headHash: SEEDED_HASH, updatedAt: SEEDED_AT },
  });
}, 120_000);

afterAll(async () => {
  try {
    await cleanup();
  } finally {
    await db.$disconnect();
    rmSync(dbDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
});

describe("SQLite restore drill on the Prisma web schema", () => {
  test("certifies schema, row counts, table data and foreign keys", () => {
    const reportPath = join(dbDir, "drill-report.json");
    const stdout = runTool(["drill", dbFile, "--report", reportPath]);
    const report = JSON.parse(readFileSync(reportPath, "utf8"));

    expect(report.format).toBe("sqlite-restore-drill-v1");
    expect(report.ok).toBe(true);
    expect(report.checks).toMatchObject({
      backup_integrity: true,
      restore_integrity: true,
      schema_equal: true,
      row_counts_equal: true,
      data_equal: true,
      foreign_key_check_clean: true,
    });
    expect(report.schema_sha256.backup).toBe(report.schema_sha256.restored);
    expect(report.tables.backup).toEqual(report.tables.restored);
    expect(report.foreign_key_violations).toEqual({ backup: 0, restored: 0 });
    expect(report.tables.restored.Patient.rows).toBe(1);
    expect(report.tables.restored.Prescription.rows).toBe(1);
    expect(report.tables.restored.AuditLog.rows).toBe(1);
    expect(report.tables.restored.AuditChainHead.rows).toBe(1);
    expect(stdout).toContain("restore drill ok");
  });

  test("a restored Prisma database remains readable with child and audit-chain records", async () => {
    const backupFile = join(dbDir, "backup.db");
    const restoredFile = join(dbDir, "restored.db");
    runTool(["backup", dbFile, backupFile]);
    runTool(["verify", backupFile]);
    runTool(["restore", backupFile, restoredFile]);

    const restored = new PrismaClient({
      datasources: { db: { url: `file:${restoredFile}` } },
    });
    try {
      const patient = await restored.patient.findUnique({ where: { id: PATIENT } });
      expect(patient).not.toBeNull();
      expect(patient?.name).toBe("Restore drill synthetic patient");
      expect(patient?.contexts).toBe("pregnancy");
      expect(patient?.organizationId).toBe(ORG);

      const prescription = await restored.prescription.findUnique({ where: { id: PRESCRIPTION } });
      expect(prescription).not.toBeNull();
      expect(prescription?.patientId).toBe(PATIENT);
      expect(prescription?.verdict).toBe("confirm_queue");
      expect(prescription?.claimedAt?.toISOString()).toBe(SEEDED_AT.toISOString());
      expect(JSON.parse(prescription!.extractionJson).synthetic).toBe(true);

      const audit = await restored.auditLog.findUnique({ where: { id: AUDIT } });
      expect(audit?.entryHash).toBe(SEEDED_HASH);
      expect(audit?.seq).toBe(1);
      expect(audit?.chainId).toBe(CHAIN);
      const head = await restored.auditChainHead.findUnique({ where: { chainId: CHAIN } });
      expect(head?.headHash).toBe(SEEDED_HASH);
      expect(head?.seq).toBe(1);
    } finally {
      await restored.$disconnect();
    }
  });
});
