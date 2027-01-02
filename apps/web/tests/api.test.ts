/**
 * Web-tier API integration tests (bun test).
 *
 * Strategy mirrors the API tier's sealed-fixture law: the perception layer
 * (LLM) is MOCKED with fixed per-line confidences so the deterministic
 * safety plane, the route handlers, the Prisma/SQLite persistence and the
 * guardrails can be tested deterministically — with or without model keys.
 *
 * Run: bun run test   (the setup creates its own isolated SQLite file and
 * pushes the Prisma schema automatically.)
 */
import { beforeAll, describe, expect, mock, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Isolated database for the whole suite. Must be set BEFORE any route module
// (and therefore the Prisma client) is imported.
const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;

beforeAll(async () => {
  // Test-isolation bootstrapping only: a throwaway tmpdir DB. Production
  // schema changes go through `prisma migrate` (audit MS-05).
  // 120s hook budget: `bunx` binary resolution plus a cold Prisma start can
  // exceed bun's 5s default on Windows, which failed the whole suite for a
  // reason that had nothing to do with the code under test.
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  // These route scenarios are about a clean adult. The production bootstrap
  // patient carries a stored heart-failure context, which is now correctly
  // applied to verification; do not rely on an undeclared/empty fixture by
  // accident. Other suites create their own profiles as needed.
  await db.organization.create({ data: { id: "org_demo", name: "API test clinic" } });
  await db.patient.create({
    data: {
      organizationId: "org_demo",
      name: "API clean adult",
      ageYears: 30,
      sex: "female",
      contexts: "",
    },
  });
}, 120_000);

// ---- sealed perception layer (the LLM never runs in tests) ----------------
const sealedLines = (pairs: { raw: string; confidence: number }[], engine: "llm" | "deterministic-fallback" = "llm") => ({
  lines: pairs,
  engine,
  llmMs: 0,
});

mock.module("@/lib/ai/extraction", () => ({
  extractPrescriptionLines: async (text: string) => {
    if (text.includes("GARBAGE")) return sealedLines([], "llm");
    const lines = text
      .split("\n")
      .filter((l) => l.trim().length > 0)
      .map((raw) => ({ raw, confidence: 0.95 }));
    return sealedLines(lines);
  },
  // copilot.ts imports this from the same module; the mock replaces ALL
  // exports, so the egress switch must be re-exported here.
  modelEgressDisabled: () => false,
}));

// bun's mock.module is hoisted; route modules must be imported AFTER it.
const { db } = await import("@/lib/db");
const verifyPOST = (await import("@/app/api/verify/route")).POST;
const plansPOST = (await import("@/app/api/plans/route")).POST;
const plansGET = (await import("@/app/api/plans/route")).GET;
const dosesPOST = (await import("@/app/api/doses/action/route")).POST;
const familyPOST = (await import("@/app/api/family/route")).POST;
const metricsGET = (await import("@/app/api/metrics/route")).GET;
const queueGET = (await import("@/app/api/queue/route")).GET;
const queuePOST = (await import("@/app/api/queue/route")).POST;
const queueHistoryGET = (await import("@/app/api/queue/history/route")).GET;

const jsonReq = (url: string, body: unknown) =>
  new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof verifyPOST>[0];

const body = async (res: Response) => (await res.json()) as { ok: boolean; data?: Record<string, unknown>; error?: string };

describe("POST /api/verify (safety plane over sealed perception)", () => {
  test("warfarin + aspirin -> severe interaction finding, persisted", async () => {
    const res = await verifyPOST(
      jsonReq("http://localhost/api/verify", {
        text: "Warf 5 mg OD 30 days\nEcosprin 75 mg OD 30 days",
        contexts: [],
      })
    );
    const b = await body(res);
    expect(b.ok).toBe(true);
    expect(b.data!.verdict).toBe("interaction");
    const findings = b.data!.findings as { severity: string; kind: string }[];
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0].severity).toBe("severe");
    expect(typeof b.data!.prescriptionId).toBe("string");
  });

  test("no medication content -> refused, never guessed", async () => {
    const res = await verifyPOST(jsonReq("http://localhost/api/verify", { text: "GARBAGE input", contexts: [] }));
    const b = await body(res);
    expect(b.data!.verdict).toBe("refused");
    expect((b.data!.findings as unknown[]).length).toBe(0);
  });

  test("input validation: too-short text is rejected", async () => {
    const res = await verifyPOST(jsonReq("http://localhost/api/verify", { text: "ab", contexts: [] }));
    const b = await body(res);
    expect(b.ok).toBe(false);
  });

  test("declared context reaches the plane: doxycycline + child -> refused (population gate)", async () => {
    // Hazard H-09: a declared child is outside the validated population, so the
    // plane refuses BEFORE screening — no interaction, contraindication or dose
    // assessment is presented. Before the gate this returned "contraindication"
    // (the doxycycline dental-staining rule); the gate now answers first.
    const res = await verifyPOST(
      jsonReq("http://localhost/api/verify", {
        text: "Doxy-1 100 mg BD 5 days",
        contexts: ["age_under_12"],
      })
    );
    const b = await body(res);
    expect(b.data!.verdict).toBe("refused");
  });
});

describe("plan lifecycle (verify -> plan -> doses -> guardrail)", () => {
  let prescriptionId = "";
  let planId = "";
  let doseId = "";

  test("clean chronic plan verifies to pass", async () => {
    const res = await verifyPOST(
      jsonReq("http://localhost/api/verify", {
        text: "Telma 40 mg OD 30 days\nGlycomet 500 mg BD 30 days",
        contexts: [],
      })
    );
    const b = await body(res);
    expect(b.data!.verdict).toBe("pass");
    prescriptionId = b.data!.prescriptionId as string;
  });

  test("plan starts from verified prescription and schedules doses", async () => {
    const res = await plansPOST(jsonReq("http://localhost/api/plans", { prescriptionId }));
    const b = await body(res);
    expect(b.ok).toBe(true);
    planId = b.data!.planId as string;
    expect(b.data!.medications).toBe(2);
    expect(Number(b.data!.dosesScheduled)).toBeGreaterThan(10);
  });

  test("GET /api/plans returns today's doses for the active plan", async () => {
    const res = await plansGET();
    const b = await body(res);
    const plan = b.data!.plan as { id: string } | null;
    expect(plan!.id).toBe(planId);
    expect((b.data!.doses as unknown[]).length).toBeGreaterThan(0);
    doseId = (b.data!.doses as { id: string }[])[0].id;
  });

  test("double-dose guardrail: replaying an action is inert", async () => {
    const first = await body(await dosesPOST(jsonReq("http://localhost/api/doses/action", { doseId, action: "taken" })));
    expect(first.data!.status).toBe("updated");
    const replay = await body(await dosesPOST(jsonReq("http://localhost/api/doses/action", { doseId, action: "taken" })));
    expect(replay.data!.status).toBe("already_acted");
    expect(replay.data!.message).toContain("never");
  });

  test("action validation: unknown action rejected", async () => {
    const res = await dosesPOST(jsonReq("http://localhost/api/doses/action", { doseId, action: "double" }));
    expect((await body(res)).ok).toBe(false);
  });

  test("starting a second plan archives the first (single active plan law)", async () => {
    const res2 = await verifyPOST(
      jsonReq("http://localhost/api/verify", { text: "Telma 40 mg OD 30 days", contexts: [] })
    );
    const pid = (await body(res2)).data!.prescriptionId as string;
    const second = await body(await plansPOST(jsonReq("http://localhost/api/plans", { prescriptionId: pid })));
    expect(second.ok).toBe(true);
    const after = await body(await plansGET());
    const plan = after.data!.plan as { id: string } | null;
    expect(plan!.id).not.toBe(planId);
  });

  test("refused prescription cannot become a plan", async () => {
    const rres = await verifyPOST(jsonReq("http://localhost/api/verify", { text: "GARBAGE", contexts: [] }));
    const refusedId = (await body(rres)).data!.prescriptionId as string | null;
    if (refusedId === null) return; // refused runs are not persisted with an id
    const res = await plansPOST(jsonReq("http://localhost/api/plans", { prescriptionId: refusedId }));
    expect((await body(res)).ok).toBe(false);
  });
});

describe("family circle", () => {
  test("linking a caregiver returns a 26-char CSPRNG join code", async () => {
    const res = await familyPOST(jsonReq("http://localhost/api/family", { caregiverName: "Ravi", relation: "son" }));
    const b = await body(res);
    expect(b.ok).toBe(true);
    expect(b.data!.joinCode as string).toMatch(/^[A-Z2-9]{26}$/);
  });

  test("malformed eventId is rejected before any lookup", async () => {
    const res = await familyPOST(
      jsonReq("http://localhost/api/family", { action: "acknowledge", eventId: "'; DROP TABLE EscalationEvent;--" })
    );
    const b = await body(res);
    expect(b.ok).toBe(false);
  });
});

describe("confirm queue state machine (MED-002)", () => {
  let prescriptionId = "";
  let fieldIndex = 0;

  test("an invented brand verifies to confirm_queue and persists a pending row", async () => {
    const res = await verifyPOST(
      jsonReq("http://localhost/api/verify", {
        // The sealed perception layer reports high confidence; the FORMULARY is
        // what fails to resolve this brand, so it can never auto-confirm.
        text: "Fakezol 500 mg OD 5 days",
        contexts: [],
      })
    );
    const b = await body(res);
    expect(b.data!.verdict).toBe("confirm_queue");
    expect(b.data!.prescriptionBand).toBe("confirm");
    prescriptionId = b.data!.prescriptionId as string;
    expect(typeof prescriptionId).toBe("string");

    const state = await body(await queueGET(new Request(`http://localhost/api/queue?prescriptionId=${prescriptionId}`)));
    const items = state.data!.items as { fieldIndex: number; state: string; why: string; band: string }[];
    expect(state.data!.blocked).toBe(true);
    expect(items.length).toBe(1);
    expect(items[0].state).toBe("pending");
    expect(items[0].why).toContain("not in formulary");
    fieldIndex = items[0].fieldIndex;
  });

  test("a plan is blocked with 409 while the queue is non-empty", async () => {
    const res = await plansPOST(jsonReq("http://localhost/api/plans", { prescriptionId }));
    expect(res.status).toBe(409);
    const b = await body(res);
    expect(b.ok).toBe(false);
    expect(b.error).toContain("human confirmation");
  });

  test("resolving with a corrected brand re-screens and unlocks the plan", async () => {
    const resolved = await body(
      await queuePOST(
        jsonReq("http://localhost/api/queue", {
          prescriptionId,
          fieldIndex,
          accepted: true,
          brandText: "Pan 40",
          actor: "pharmacist",
          note: "corrected misread",
        })
      )
    );
    expect(resolved.data!.status).toBe("resolved");
    const q = resolved.data!.queue as { blocked: boolean; confirmed: number };
    expect(q.blocked).toBe(false);
    expect(q.confirmed).toBe(1);

    const plan = await body(await plansPOST(jsonReq("http://localhost/api/plans", { prescriptionId })));
    expect(plan.ok).toBe(true);
  });

  test("replays are refused, not applied (first transition wins)", async () => {
    const replay = await body(
      await queuePOST(jsonReq("http://localhost/api/queue", { prescriptionId, fieldIndex, accepted: false }))
    );
    expect(replay.data!.status).toBe("already_resolved");
    const item = replay.data!.item as { state: string };
    expect(item.state).toBe("confirmed"); // the reject did NOT overwrite the confirm
  });

  test("queue history is append-only and complete", async () => {
    const res = await queueHistoryGET(new Request(`http://localhost/api/queue/history?prescriptionId=${prescriptionId}`));
    const b = await body(res);
    const transitions = b.data!.transitions as { fromState: string; toState: string }[];
    expect(transitions.map((t) => `${t.fromState}->${t.toState}`)).toEqual(["none->pending", "pending->confirmed"]);
  });

  test("an uncorrected invented brand cannot be confirmed (422)", async () => {
    const v = await body(
      await verifyPOST(jsonReq("http://localhost/api/verify", { text: "Nonsensex 20 mg OD 3 days", contexts: [] }))
    );
    const pid = v.data!.prescriptionId as string;
    const state = await body(await queueGET(new Request(`http://localhost/api/queue?prescriptionId=${pid}`)));
    const items = state.data!.items as { fieldIndex: number }[];
    const res = await queuePOST(
      jsonReq("http://localhost/api/queue", { prescriptionId: pid, fieldIndex: items[0].fieldIndex, accepted: true })
    );
    expect(res.status).toBe(422);
  });
});

describe("metrics", () => {
  test("counters moved after the suite exercised the pipeline", async () => {
    const res = await metricsGET();
    const b = await body(res);
    const d = b.data as { verifications: number; dataset: { brands: number }; confirmQueuePending: number };
    expect(d.verifications).toBeGreaterThan(3);
    expect(d.dataset.brands).toBeGreaterThan(50);
    expect(typeof d.confirmQueuePending).toBe("number");
  });
});
