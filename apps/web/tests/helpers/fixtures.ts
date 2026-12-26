/**
 * Shared database fixtures for the web suite (SEC-002 follow-on).
 *
 * WHY THIS FILE EXISTS. Since tenancy landed, `Patient.organizationId` is a
 * required foreign key into `Organization`. Every test file that creates a
 * patient has to satisfy it, and before this helper each one wrote
 * `db.patient.create({ data: { name: "…" } })` and relied on the column's
 * sentinel `@default("org_demo")` — which points at a row that a throwaway
 * database does not have. The insert was rejected with Prisma `P2003`
 * ("Foreign key constraint violated"), and because that happened inside a
 * `beforeAll`, the whole file failed with a `TypeError` in its cleanup hook
 * rather than a `P2003`, which is why it read as a fixture-timeout problem.
 *
 * The sentinel default is correct and must stay: it is what lets `prisma db push`
 * add a NOT NULL column to an already-populated database. What was missing is the
 * row it points at, and that is all this module mints.
 *
 * WHY A HELPER AND NOT A `beforeAll` IN EACH FILE. Eight files bootstrap their own
 * database and several of them share one process. A per-file copy would be eight
 * places to forget the next time the tenancy model moves. One upsert, called
 * wherever a patient is created, cannot drift.
 *
 * The upsert is idempotent on purpose: bun runs every test file in one process,
 * so an earlier file's route traffic may already have caused
 * `ensureDefaultOrganization()` to mint the row. `create` would be a guaranteed
 * primary-key collision (P2002); `upsert` is a no-op in that case.
 */
import { db } from "@/lib/db";

/** The sentinel organisation every patient row defaults to. Mirrors
 *  `DEFAULT_ORGANIZATION_ID` in `@/lib/session`, restated here rather than
 *  imported because importing the session module pulls in `next/headers`, whose
 *  `cookies()` throws outside a request scope — fine at runtime (it is caught),
 *  but it makes a pure data fixture depend on a request-boundary module. */
export const DEFAULT_ORG = "org_demo";

/**
 * Ensure the sentinel organisation exists, then create a patient inside it.
 *
 * Returns the created row, so a call site reads exactly like the
 * `db.patient.create` it replaces.
 */
export async function createPatient(data: {
  name: string;
  contexts?: string;
  ageYears?: number | null;
  sex?: string | null;
  organizationId?: string;
}) {
  const organizationId = data.organizationId ?? DEFAULT_ORG;
  await db.organization.upsert({
    where: { id: organizationId },
    update: {},
    create: { id: organizationId, name: organizationId === DEFAULT_ORG ? "Demo clinic" : organizationId },
  });
  return db.patient.create({
    data: {
      name: data.name,
      contexts: data.contexts ?? "",
      ageYears: data.ageYears ?? null,
      sex: data.sex ?? null,
      organizationId,
    },
  });
}

/**
 * The patient a route resolves for the sentinel organisation, creating one when
 * the database has none.
 *
 * This is the fixture half of `scopeFor(principal)`: the routes answer for
 * whatever patient the principal's organisation owns first, so a file that
 * inserted its own patient would not be the patient the route speaks for. Files
 * that need "the served patient" use this; files that need a deliberately foreign
 * patient use `createPatient` with a different `organizationId`.
 */
export async function servedPatient() {
  const existing = await db.patient.findFirst({
    where: { organizationId: DEFAULT_ORG },
    orderBy: { createdAt: "asc" },
  });
  if (existing) return existing;
  return createPatient({ name: "Served patient" });
}
