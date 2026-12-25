/**
 * Two organisations on one instance must not see each other (SEC-002).
 *
 * This is the register's own acceptance criterion written as a test that drives
 * the REAL handlers rather than the helper in isolation:
 *
 *   "A cross-tenant read returns 404 indistinguishable from a missing row (no
 *    existence oracle). A test suite creates two organisations and asserts that no
 *    route yields org B's data to org A's session."
 *
 * WHAT THIS FILE PROVES, AND WHAT IT DOES NOT.
 *
 * It proves the isolation primitive works: every route that resolves identity goes
 * through `scopeFor(principal)`, which filters on `organizationId`, so a principal
 * in org A cannot reach a row belonging to org B even when it supplies B's exact
 * cuid. It proves the refusal is indistinguishable from "does not exist", which is
 * the anti-oracle half of the criterion.
 *
 * It does NOT prove the 401 gate, because that gate is deliberately not landed:
 * there is no login route yet, and Playwright's readiness probe sits on an
 * unauthenticated path. `currentPrincipal()` resolves an anonymous request to the
 * default organisation, so these tests drive the handlers exactly as the browser
 * does today. When the login route ships, the same assertions hold with a real
 * cookie; only the principal construction at the top of each test changes.
 *
 * It also does NOT prove row-level security. SQLite has no RLS, no roles and no
 * `SET LOCAL`, so item 4 of SEC-002's remediation cannot be satisfied on this
 * engine and is not claimed. A future query that bypasses `scopeFor` is stopped by
 * review, not by the database.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dbDir = mkdtempSync(join(tmpdir(), "medisaathi-tenancy-test-"));
const dbUrl = `file:${join(dbDir, "test.db")}`;
process.env.DATABASE_URL = dbUrl;

/** Org A is the default organisation — the one an anonymous principal resolves to.
 *  Org B is a second clinic sharing the same database file. */
const ORG_A = "org_demo";
const ORG_B = "org_beta";

const { db } = await import("@/lib/db");
const { DEFAULT_ORGANIZATION_ID, scopeFor, ensureScopePatient, currentPrincipal } = await import(
  "@/lib/session"
);
import type { Principal } from "@/lib/session";

const { GET: plansGET, POST: plansPOST } = await import("@/app/api/plans/route");
const { GET: queueGET, POST: queuePOST } = await import("@/app/api/queue/route");
const { GET: historyGET } = await import("@/app/api/queue/history/route");
const { POST: dosesPOST } = await import("@/app/api/doses/action/route");
const { GET: familyGET } = await import("@/app/api/family/route");
const { GET: remindersGET } = await import("@/app/api/reminders/route");
const { GET: analyticsGET } = await import("@/app/api/analytics/route");
const { GET: metricsGET } = await import("@/app/api/metrics/route");
const { bumpMetric } = await import("@/lib/api-helpers");

let patientA: { id: string };
let patientB: { id: string };

/** A principal for org B, built by hand. There is no login route yet, so this is
 *  the shape `currentPrincipal()` will return once one exists. */
const principalB: Principal = {
  organizationId: ORG_B,
  userId: null,
  role: "owner",
  authenticated: false,
};

const jsonReq = (url: string, body: unknown) =>
  new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const body = async (res: Response) =>
  (await res.json()) as { ok: boolean; data?: Record<string, unknown>; error?: string };

beforeAll(async () => {
  execSync("bunx prisma db push --skip-generate", {
    cwd: join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });

  // IDEMPOTENT, because bun runs every test file in ONE process against one
  // SQLite file: an earlier file's route traffic may already have caused
  // `ensureDefaultOrganization()` to upsert `org_demo`, so a bare `create` here is
  // a guaranteed primary-key collision (P2002) rather than an isolated fixture.
  // Upsert makes the block safe on a fresh database, on a shared one, and on a
  // re-run of this file alone.
  //
  // `org_demo` may also already own a patient minted by an earlier file's verify
  // (the demo identity). It is not deleted — it is a legitimate row, and removing
  // it would change what the other files' assertions observe. Clinic A's fixture
  // is instead inserted FIRST with an explicit createdAt that sorts before any
  // such row, because `scopeFor` breaks the tie with `orderBy: createdAt asc`.
  await db.organization.upsert({ where: { id: ORG_A }, update: {}, create: { id: ORG_A, name: "Clinic A" } });
  await db.organization.upsert({ where: { id: ORG_B }, update: {}, create: { id: ORG_B, name: "Clinic B" } });

  const earliest = new Date("2020-01-01T00:00:00.000Z");
  patientA = await db.patient.upsert({
    where: { id: `tenancy_patient_a` },
    update: { organizationId: ORG_A, name: "Asha (clinic A)" },
    create: {
      id: "tenancy_patient_a",
      organizationId: ORG_A,
      name: "Asha (clinic A)",
      contexts: "",
      ageYears: 67,
      sex: "female",
      createdAt: earliest,
    },
  });
  patientB = await db.patient.upsert({
    where: { id: `tenancy_patient_b` },
    update: { organizationId: ORG_B, name: "Bina (clinic B)" },
    create: {
      id: "tenancy_patient_b",
      organizationId: ORG_B,
      name: "Bina (clinic B)",
      contexts: "",
      ageYears: 54,
      sex: "female",
      createdAt: new Date(earliest.getTime() + 1000),
    },
  });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
});

describe("the principal resolves to one organisation", () => {
  test("an anonymous request resolves to the default organisation, not to 'whatever row came first'", async () => {
    const principal = await currentPrincipal();
    expect(principal.organizationId).toBe(DEFAULT_ORGANIZATION_ID);
    // Today's posture, made explicit: anonymous is a named state, not an absence.
    expect(principal.authenticated).toBe(false);
    expect(principal.userId).toBe(null);
  });

  test("scopeFor never crosses organisations, even when both have a patient", async () => {
    const forA = await scopeFor({ ...principalB, organizationId: ORG_A });
    const forB = await scopeFor(principalB);
    expect(forA?.id).toBe(patientA.id);
    expect(forB?.id).toBe(patientB.id);
    expect(forA?.id).not.toBe(forB?.id);
  });

  test("scopeFor returns null — not another org's patient — when the org owns none", async () => {
    // Upsert, not create: a previous run that failed between here and the
    // delete would otherwise collide on the primary key forever after.
    await db.organization.upsert({
      where: { id: "org_empty" },
      update: {},
      create: { id: "org_empty", name: "Empty clinic" },
    });
    const resolved = await scopeFor({ ...principalB, organizationId: "org_empty" });
    expect(resolved).toBe(null);
    await db.organization.delete({ where: { id: "org_empty" } });
  });

  test("ensureScopePatient mints a patient inside the caller's own org", async () => {
    await db.organization.upsert({
      where: { id: "org_solo" },
      update: {},
      create: { id: "org_solo", name: "Solo clinic" },
    });
    // Drop any patient a previously interrupted run left behind, so the test is
    // exercising "mint when the org has none" rather than "return what is there".
    await db.patient.deleteMany({ where: { organizationId: "org_solo" } });
    const patient = await ensureScopePatient({ ...principalB, organizationId: "org_solo" });
    expect(patient.organizationId).toBe("org_solo");

    const rows = await db.patient.findMany({ where: { organizationId: "org_solo" } });
    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe(patient.id);

    // Patient first, then the org — the foreign key is RESTRICT.
    await db.patient.delete({ where: { id: patient.id } });
    await db.organization.delete({ where: { id: "org_solo" } });
  });
});

describe("no route yields org B's data to org A", () => {
  /** A prescription belonging to clinic B, written directly so the fixture does not
   *  depend on verify's behaviour. */
  let rxOfB: { id: string };

  beforeAll(async () => {
    rxOfB = await db.prescription.create({
      data: {
        rawText: "Warf 5 mg OD 30 days",
        verdict: "confirm_queue",
        confidence: 0.82,
        extractionJson: JSON.stringify({ lines: [], engine: "test" }),
        findingsJson: "[]",
        engineSnapshot: "test",
        patientId: patientB.id,
        claimedAt: new Date(),
      },
    });
    await db.confirmQueueItem.create({
      data: {
        prescriptionId: rxOfB.id,
        fieldIndex: 0,
        rawText: "Warf",
        readingConfidence: 0.82,
        fused: 0.82,
        band: "confirm",
        state: "pending",
      },
    });
  });

  test("GET /api/plans never returns clinic B's patient", async () => {
    const res = await plansGET();
    expect(res.status).toBe(200);
    const json = await body(res);
    expect(JSON.stringify(json)).not.toContain("Bina (clinic B)");
  });

  test("GET /api/analytics never reports clinic B's plan", async () => {
    const plan = await db.therapyPlan.create({
      data: { patientId: patientB.id, label: "B-only plan", status: "active" },
    });
    const json = await body(await analyticsGET());
    expect(JSON.stringify(json)).not.toContain("B-only plan");
    expect(json.data?.hasPlan).toBe(false);
    await db.therapyPlan.delete({ where: { id: plan.id } });
  });

  test("GET /api/reminders serves A's defaults, never B's saved setting", async () => {
    await db.reminderSetting.create({
      data: { patientId: patientB.id, leadMinutes: 45, lateMinutes: 30 },
    });
    const json = await body(await remindersGET());
    const settings = json.data?.settings as { leadMinutes?: number } | undefined;
    expect(settings).toBeDefined();
    expect(settings?.leadMinutes).not.toBe(45);
    await db.reminderSetting.deleteMany({ where: { patientId: patientB.id } });
  });

  test("GET /api/family never lists clinic B's caregivers", async () => {
    await db.caregiverLink.create({
      data: { patientId: patientB.id, caregiverName: "Bina's son", relation: "son", code: "ZZZZZZZZ" },
    });
    const json = await body(await familyGET(new Request("http://localhost/api/family")));
    expect(JSON.stringify(json)).not.toContain("Bina's son");
    expect(JSON.stringify(json)).not.toContain("ZZZZZZZZ");
    await db.caregiverLink.deleteMany({ where: { patientId: patientB.id } });
  });

  test("GET /api/queue/history for B's prescription returns the empty history a missing id gets", async () => {
    const res = await historyGET(
      new Request(`http://localhost/api/queue/history?prescriptionId=${rxOfB.id}`),
    );
    expect(res.status).toBe(200);
    const json = await body(res);
    // The anti-oracle requirement: indistinguishable from an id that never existed.
    expect(json.data?.transitions).toEqual([]);
    expect(json.data?.count).toBe(0);
  });

  test("POST /api/queue resolving B's field is refused exactly as a missing field is", async () => {
    const res = await queuePOST(
      jsonReq("http://localhost/api/queue", {
        prescriptionId: rxOfB.id,
        fieldIndex: 0,
        accepted: true,
        brandText: "Warf",
      }),
    );
    expect(res.status).toBe(404);
    const crossTenant = (await body(res)).error;

    const missing = await queuePOST(
      jsonReq("http://localhost/api/queue", {
        prescriptionId: "clxdoesnotexist000000000",
        fieldIndex: 0,
        accepted: true,
        brandText: "Warf",
      }),
    );
    expect(missing.status).toBe(404);
    expect((await body(missing)).error).toBe(crossTenant);

    // B's row is untouched.
    const after = await db.confirmQueueItem.findUnique({
      where: { prescriptionId_fieldIndex: { prescriptionId: rxOfB.id, fieldIndex: 0 } },
    });
    expect(after?.state).toBe("pending");
  });

  test("POST /api/plans cannot start a plan from B's prescription", async () => {
    const res = await plansPOST(jsonReq("http://localhost/api/plans", { prescriptionId: rxOfB.id }));
    expect(res.status).toBe(404);
    const crossTenant = (await body(res)).error;

    const missing = await plansPOST(
      jsonReq("http://localhost/api/plans", { prescriptionId: "clxdoesnotexist000000000" }),
    );
    expect(missing.status).toBe(404);
    expect((await body(missing)).error).toBe(crossTenant);

    const plans = await db.therapyPlan.findMany({ where: { prescriptionId: rxOfB.id } });
    expect(plans.length).toBe(0);
  });

  test("POST /api/doses/action on one of B's doses is answered as 'Dose not found'", async () => {
    // Build a real dose chain for clinic B so the id resolves to a genuine row.
    const plan = await db.therapyPlan.create({
      data: { patientId: patientB.id, label: "B plan", status: "active" },
    });
    const med = await db.medication.create({
      data: {
        planId: plan.id,
        brand: "Warf 5",
        molecule: "warfarin",
        doseMg: 5,
        frequencyCode: "OD",
        timesJson: JSON.stringify(["09:00"]),
        durationDays: 30,
      },
    });
    const dose = await db.dose.create({
      data: { medicationId: med.id, scheduledAt: new Date(), status: "pending" },
    });

    const res = await dosesPOST(
      jsonReq("http://localhost/api/doses/action", { doseId: dose.id, action: "taken" }),
    );
    expect(res.status).toBe(404);
    expect((await body(res)).error).toBe("Dose not found");

    // The other patient's adherence timeline is untouched.
    const after = await db.dose.findUnique({ where: { id: dose.id } });
    expect(after?.status).toBe("pending");
    expect(after?.actedAt).toBe(null);

    await db.dose.deleteMany({ where: { medicationId: med.id } });
    await db.medication.delete({ where: { id: med.id } });
    await db.therapyPlan.delete({ where: { id: plan.id } });
  });

  test("GET /api/queue's work list never contains clinic B's pending field", async () => {
    const json = await body(await queueGET(new Request("http://localhost/api/queue")));
    const open = (json.data?.open ?? []) as { prescriptionId?: string }[];
    expect(open.some((r) => r.prescriptionId === rxOfB.id)).toBe(false);
  });
});

describe("aggregates are per-organisation, not global", () => {
  test("GET /api/metrics counts only the caller's organisation", async () => {
    await db.escalationEvent.create({
      data: { patientId: patientB.id, kind: "manual", severity: "info", message: "clinic B only" },
    });

    const json = await body(await metricsGET());
    const eventsForA = json.data?.escalationEvents as number;

    // A's number must equal A's own row count, never the deployment-wide sum.
    const aOnly = await db.escalationEvent.count({ where: { patient: { organizationId: ORG_A } } });
    const bothOrgs = await db.escalationEvent.count();
    expect(eventsForA).toBe(aOnly);
    if (bothOrgs !== aOnly) expect(eventsForA).not.toBe(bothOrgs);

    await db.escalationEvent.deleteMany({ where: { patientId: patientB.id } });
  });

  test("the same metric key in two orgs is two rows, not one shared counter", async () => {
    // The schema change that makes this possible: @@unique([organizationId, key])
    // replaces @unique(key).
    await bumpMetric(ORG_A, "isolation_probe", 5);
    await bumpMetric(ORG_B, "isolation_probe", 9);

    const a = await db.metric.findUnique({
      where: { organizationId_key: { organizationId: ORG_A, key: "isolation_probe" } },
    });
    const b = await db.metric.findUnique({
      where: { organizationId_key: { organizationId: ORG_B, key: "isolation_probe" } },
    });
    expect(a?.value).toBe(5);
    expect(b?.value).toBe(9);
    expect(a?.id).not.toBe(b?.id);
  });
});

describe("the cold-clone demo still works", () => {
  test("ensureDefaultOrganization is idempotent — two calls, one organisation", async () => {
    const { ensureDefaultOrganization } = await import("@/lib/session");
    const before = await db.organization.count();
    const first = await ensureDefaultOrganization();
    const second = await ensureDefaultOrganization();
    expect(first.id).toBe(DEFAULT_ORGANIZATION_ID);
    expect(second.id).toBe(first.id);
    expect(await db.organization.count()).toBe(before);
  });
});
