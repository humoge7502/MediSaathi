/**
 * Privacy-safe AI failure logging (Phase Six).
 *
 * The point of these tests is the ABSENCE of content: the allowlist copies
 * stage/provider/model/error-name/error-code/breaker-state/latency and nothing
 * else, so a patient's question or prescription text cannot reach the table
 * even when a caller passes it on the error object. Also pins org-scoped
 * reading, latency bounds and that a failed write never throws into the
 * caller's fallback path.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-ai-failure-log-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const log = await import("@/lib/ai/failure-log");

const ORG_A = "org_ai_fail_a";
const ORG_B = "org_ai_fail_b";
const SECRET_TEXT = "Asha Sharma takes Warfarin 5 mg and has a peptic ulcer";

async function cleanup() {
  await db.aiFailureEvent.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
  await db.aiFailureEvent.deleteMany({ where: { organizationId: null } });
}

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await cleanup();
}, 120_000);

afterAll(async () => {
  await cleanup();
}, 60_000);

describe("sanitizeAiFailure — an allowlist, not a redactor", () => {
  test("keeps the allowlisted failure metadata", () => {
    const s = log.sanitizeAiFailure({
      stage: "copilot",
      error: { name: "AbortError", code: "ETIMEDOUT" },
      latencyMs: 1234.6,
      organizationId: ORG_A,
      breakerState: "open",
      model: "model-v1",
    });
    expect(s).toEqual({
      organizationId: ORG_A,
      stage: "copilot",
      provider: "zai",
      model: "model-v1",
      errorName: "AbortError",
      errorCode: "ETIMEDOUT",
      breakerState: "open",
      latencyMs: 1235,
    });
  });

  test("ignores content fields on the input and on the error object", () => {
    const input = {
      stage: "extraction",
      error: {
        name: "Error",
        code: "ECONNRESET",
        message: `provider said: ${SECRET_TEXT}`,
        stack: `Error: ${SECRET_TEXT}\n at foo`,
      },
      latencyMs: 10,
      organizationId: ORG_A,
      question: SECRET_TEXT,
      answer: SECRET_TEXT,
      text: SECRET_TEXT,
      rawText: SECRET_TEXT,
      prompt: SECRET_TEXT,
      history: [{ role: "user", content: SECRET_TEXT }],
    } as unknown as Parameters<typeof log.sanitizeAiFailure>[0];
    const s = log.sanitizeAiFailure(input);
    expect(Object.keys(s).sort()).toEqual([
      "breakerState",
      "errorCode",
      "errorName",
      "latencyMs",
      "model",
      "organizationId",
      "provider",
      "stage",
    ]);
    expect(JSON.stringify(s)).not.toContain("Asha");
    expect(JSON.stringify(s)).not.toContain("Warfarin");
    expect(s.errorName).toBe("Error");
    expect(s.errorCode).toBe("ECONNRESET");
  });

  test("an error name carrying text is replaced by 'Error'", () => {
    const s = log.sanitizeAiFailure({
      stage: "copilot",
      error: { name: `TypeError: ${SECRET_TEXT}` },
    });
    expect(s.errorName).toBe("Error");
    expect(JSON.stringify(s)).not.toContain("Asha");
  });

  test("out-of-pattern values fall back safely", () => {
    const s = log.sanitizeAiFailure({
      stage: "not-a-stage",
      error: { name: "E", code: "lowercase_bad" },
      latencyMs: -50,
      organizationId: "x".repeat(65),
      provider: "Bad Provider!",
      model: "has spaces",
      breakerState: "melted",
    });
    expect(s).toEqual({
      organizationId: null,
      stage: "other",
      provider: "zai",
      model: null,
      errorName: "E",
      errorCode: null,
      breakerState: null,
      latencyMs: 0,
    });
  });

  test("latency is bounded and non-finite/negative values become 0", () => {
    expect(log.sanitizeAiFailure({ stage: "copilot", latencyMs: 99_999_999 }).latencyMs).toBe(600_000);
    expect(log.sanitizeAiFailure({ stage: "copilot", latencyMs: Number.NaN }).latencyMs).toBe(0);
    expect(log.sanitizeAiFailure({ stage: "copilot", latencyMs: -5 }).latencyMs).toBe(0);
    expect(log.sanitizeAiFailure({ stage: "copilot", latencyMs: "100" as unknown as number }).latencyMs).toBe(0);
  });

  test("a non-object error is recorded as the generic Error", () => {
    for (const err of ["string error " + SECRET_TEXT, null, undefined, 42]) {
      const s = log.sanitizeAiFailure({ stage: "extraction", error: err });
      expect(s.errorName).toBe("Error");
      expect(s.errorCode).toBeNull();
      expect(JSON.stringify(s)).not.toContain("Asha");
    }
  });
});

describe("recordAiFailure — persistence and scoping", () => {
  test("persists only the sanitized record; no content reaches the table", async () => {
    const err = Object.assign(new Error(`leaked ${SECRET_TEXT}`), { code: "ECONNRESET" });
    await log.recordAiFailure({
      stage: "copilot",
      error: err,
      latencyMs: 42,
      organizationId: ORG_A,
      breakerState: "closed",
      model: "model-v1",
    });
    const row = await db.aiFailureEvent.findFirst({ where: { organizationId: ORG_A } });
    expect(row).not.toBeNull();
    expect(row!.stage).toBe("copilot");
    expect(row!.errorName).toBe("Error");
    expect(row!.errorCode).toBe("ECONNRESET");
    expect(row!.latencyMs).toBe(42);
    expect(row!.breakerState).toBe("closed");
    expect(row!.model).toBe("model-v1");
    const raw = JSON.stringify(row);
    expect(raw).not.toContain("leaked");
    expect(raw).not.toContain("Asha");
    expect(raw).not.toContain("Warfarin");
  });

  test("listAiFailures is org-scoped, newest first, limit-clamped", async () => {
    await db.aiFailureEvent.deleteMany({ where: { organizationId: { in: [ORG_A, ORG_B] } } });
    const t = (min: number) => new Date(Date.UTC(2026, 0, 1, 0, min));
    await db.aiFailureEvent.create({
      data: { organizationId: ORG_A, stage: "extraction", errorName: "Error", createdAt: t(1) },
    });
    await db.aiFailureEvent.create({
      data: { organizationId: ORG_A, stage: "copilot", errorName: "AbortError", createdAt: t(2) },
    });
    await db.aiFailureEvent.create({
      data: { organizationId: ORG_B, stage: "copilot", errorName: "Error", createdAt: t(3) },
    });
    const a = await log.listAiFailures(ORG_A);
    expect(a.map((r) => r.stage)).toEqual(["copilot", "extraction"]);
    expect(a.every((r) => r.organizationId === ORG_A)).toBe(true);
    expect((await log.listAiFailures(ORG_A, 1)).length).toBe(1);
    expect((await log.listAiFailures(ORG_B)).length).toBe(1);
    expect((await log.listAiFailures(null)).length).toBe(0);
  });

  test("an unattributed failure (null organisation) is stored in its own bucket", async () => {
    await log.recordAiFailure({ stage: "extraction", error: new Error("x"), latencyMs: 1 });
    const rows = await log.listAiFailures(null);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].organizationId).toBeNull();
    expect(rows[0].stage).toBe("extraction");
  });

  test("a write failure never throws into the caller", async () => {
    const { spyOn } = await import("bun:test");
    const spy = spyOn(db.aiFailureEvent, "create").mockRejectedValue(new Error("db down"));
    try {
      await expect(
        log.recordAiFailure({ stage: "copilot", error: new Error("x"), organizationId: ORG_A }),
      ).resolves.toBeUndefined();
    } finally {
      spy.mockRestore();
    }
  });
});

describe("configuredModelLabel", () => {
  test("accepts a safe model label from the environment and rejects junk", () => {
    const prev = process.env.MEDISAATHI_AI_MODEL;
    try {
      process.env.MEDISAATHI_AI_MODEL = "zai-model-2026.1";
      expect(log.configuredModelLabel()).toBe("zai-model-2026.1");
      process.env.MEDISAATHI_AI_MODEL = "model with spaces";
      expect(log.configuredModelLabel()).toBeNull();
      delete process.env.MEDISAATHI_AI_MODEL;
      expect(log.configuredModelLabel()).toBeNull();
    } finally {
      if (prev === undefined) delete process.env.MEDISAATHI_AI_MODEL;
      else process.env.MEDISAATHI_AI_MODEL = prev;
    }
  });
});
