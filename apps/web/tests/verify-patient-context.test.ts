/**
 * H-09 route-level regression: the selected patient's stored age/contexts are
 * authoritative for verification and plan re-screening.
 *
 * Before this fix the verify panel posted only its per-visit toggles and
 * /api/verify ignored the stored patient profile. A registered 8-year-old with
 * an empty context list could therefore receive a clean adult verdict, and an
 * older "pass" prescription for that child could still start a therapy plan.
 */
import { beforeAll, describe, expect, mock, setDefaultTimeout, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-patient-context-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;
setDefaultTimeout(20_000);

const { db } = await import("@/lib/db");
const {
  agePopulationContext,
  mergeVerificationContexts,
} = await import("@/lib/patient-contexts");
const { runSafetyPlane } = await import("@/lib/safety/engine");
const { applyRegimenEscalation } = await import("@/lib/regimen-state");

const CLEAN = "Telma 40 mg OD 30 days\nGlycomet 500 mg BD 30 days";

const sealedLines = (text: string) => ({
  lines: text
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((raw) => ({ raw: raw.trim(), confidence: 0.95 })),
  engine: "llm" as const,
  llmMs: 0,
});

mock.module("@/lib/ai/extraction", () => ({
  extractPrescriptionLines: async (text: string) => sealedLines(text),
  modelEgressDisabled: () => false,
}));

const verifyPOST = (await import("@/app/api/verify/route")).POST;
const plansPOST = (await import("@/app/api/plans/route")).POST;

const jsonReq = (url: string, body: unknown) =>
  new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof verifyPOST>[0];

const body = async (res: Response) =>
  (await res.json()) as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: string;
  };

let patientId = "";

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  await db.organization.create({ data: { id: "org_demo", name: "Context gate test" } });
  const patient = await db.patient.create({
    data: {
      organizationId: "org_demo",
      name: "Context gate patient",
      ageYears: 30,
      contexts: "",
    },
    select: { id: true },
  });
  patientId = patient.id;
}, 120_000);

async function setProfile(ageYears: number | null, contexts: string) {
  await db.patient.update({ where: { id: patientId }, data: { ageYears, contexts } });
}

async function verify(text: string, contexts: string[] = []) {
  const res = await verifyPOST(jsonReq("http://localhost/api/verify", { text, contexts }));
  return { res, parsed: await body(res) };
}

describe("age-band derivation and context merge", () => {
  test("maps stored age only to existing paediatric gate bands", () => {
    expect(agePopulationContext(0)).toBe("age_under_2");
    expect(agePopulationContext(1)).toBe("age_under_2");
    expect(agePopulationContext(2)).toBe("age_under_4");
    expect(agePopulationContext(3)).toBe("age_under_4");
    expect(agePopulationContext(4)).toBe("age_under_12");
    expect(agePopulationContext(11)).toBe("age_under_12");
    expect(agePopulationContext(12)).toBe("age_under_16");
    expect(agePopulationContext(15)).toBe("age_under_16");
    expect(agePopulationContext(16)).toBe("age_under_18");
    expect(agePopulationContext(17)).toBe("age_under_18");
    expect(agePopulationContext(18)).toBeNull();
    expect(agePopulationContext(null)).toBeNull();
    expect(agePopulationContext(Number.NaN)).toBeNull();
    expect(agePopulationContext(-1)).toBeNull();
  });

  test("merges stored contexts, derived age and visit declarations without duplicates", () => {
    expect(
      mergeVerificationContexts("pregnancy, heart_failure", 8, [
        "renal_severe",
        "pregnancy",
      ]),
    ).toEqual(["pregnancy", "heart_failure", "age_under_12", "renal_severe"]);
    expect(mergeVerificationContexts("", 30, [])).toEqual([]);
    expect(mergeVerificationContexts(null, null, ["renal_severe"])).toEqual([
      "renal_severe",
    ]);
  });
});

describe("server-authoritative profile context", () => {
  test("an 8-year-old with empty toggles cannot receive a clean adult verdict", async () => {
    await setProfile(8, "");
    const { res, parsed } = await verify(CLEAN, []);
    expect(res.status).toBe(200);
    expect(parsed.ok).toBe(true);
    expect(parsed.data!.verdict).toBe("refused");
    expect(String(parsed.data!.headline)).toContain("Not evaluated");
    expect(String(parsed.data!.headline)).toContain("child");
    expect(parsed.data!.findings).toEqual([]);
    expect(parsed.data!.confirmQueue).toEqual([]);
    expect(parsed.data!.regimen).toBeNull();

    const stored = await db.prescription.findFirst({
      where: { patientId },
      orderBy: { createdAt: "desc" },
    });
    expect(JSON.parse(stored!.contextsJson)).toContain("age_under_12");

    const event = await db.auditLog.findFirst({
      where: { organizationId: "org_demo", action: "verify.run" },
      orderBy: { createdAt: "desc" },
    });
    expect(JSON.parse(event!.metaJson)).toMatchObject({
      verdict: "refused",
      populationReason: "outside_validated_population",
    });
  });

  test("a stored pregnancy context is applied when the request sends none", async () => {
    await setProfile(30, "pregnancy");
    const { parsed } = await verify(CLEAN, []);
    expect(parsed.data!.verdict).toBe("refused");
    expect(String(parsed.data!.headline)).toContain("pregnancy");
    const stored = await db.prescription.findFirst({
      where: { patientId },
      orderBy: { createdAt: "desc" },
    });
    expect(JSON.parse(stored!.contextsJson)).toContain("pregnancy");
  });

  test("visit-specific context remains additive for an adult profile", async () => {
    await setProfile(30, "");
    const { parsed } = await verify(CLEAN, ["renal_severe"]);
    expect(parsed.data!.verdict).toBe("refused");
    expect(String(parsed.data!.headline)).toContain("severe renal impairment");
    const stored = await db.prescription.findFirst({
      where: { patientId },
      orderBy: { createdAt: "desc" },
    });
    expect(JSON.parse(stored!.contextsJson)).toContain("renal_severe");
  });

  test("an adult with no stored or declared exclusion context remains a pass control", async () => {
    await setProfile(30, "");
    const { parsed } = await verify(CLEAN, []);
    expect(parsed.data!.verdict).toBe("pass");
    expect(parsed.data!.regimen).toBeNull();
  });

  test("a legacy pass prescription for the child cannot start a plan", async () => {
    await setProfile(8, "");
    const legacy = await db.prescription.create({
      data: {
        rawText: CLEAN,
        verdict: "pass",
        confidence: 1,
        extractionJson: JSON.stringify({
          lines: [
            { raw: "Telma 40 mg OD 30 days", confidence: 0.95 },
            { raw: "Glycomet 500 mg BD 30 days", confidence: 0.95 },
          ],
          engine: "llm",
        }),
        findingsJson: "[]",
        engineSnapshot: "legacy-test",
        contextsJson: "[]",
        patientId,
        claimedAt: new Date(),
      },
    });
    const before = await db.therapyPlan.count({ where: { patientId } });
    const res = await plansPOST(
      jsonReq("http://localhost/api/plans", { prescriptionId: legacy.id }),
    );
    const parsed = await body(res);
    expect(res.status).toBe(409);
    expect(parsed.ok).toBe(false);
    expect(String(parsed.error)).toContain("Not evaluated");
    expect(await db.therapyPlan.count({ where: { patientId } })).toBe(before);
    const event = await db.auditLog.findFirst({
      where: { organizationId: "org_demo", action: "plan.screen_refused" },
      orderBy: { createdAt: "desc" },
    });
    expect(JSON.parse(event!.metaJson)).toMatchObject({
      prescriptionId: legacy.id,
      populationReason: "outside_validated_population",
    });
  });
});

describe("regimen screen cannot publish a pass beside a refusal", () => {
  test("a refused base verdict suppresses the regimen sub-verdict", async () => {
    const report = runSafetyPlane({
      rawLines: CLEAN.split("\n"),
      contexts: ["age_under_12"],
    });
    expect(report.verdict).toBe("refused");
    const result = await applyRegimenEscalation(
      {
        organizationId: "org_demo",
        userId: null,
        role: "owner",
        authenticated: false,
      },
      report,
      {
        lines: CLEAN.split("\n").map((raw) => ({ raw, confidence: 0.95 })),
        engine: "llm",
      },
      ["age_under_12"],
    );
    expect(result.regimen).toBeNull();
    expect(result.finalVerdict).toBe("refused");
    expect(result.confirmQueue).toEqual([]);
    expect(result.escalated).toBe(false);
  });
});
