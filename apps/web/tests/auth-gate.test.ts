/**
 * Authentication gate — policy and route coverage (SEC-001).
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * `src/lib/auth-gate.ts` enforces "authenticate unless explicitly opted out"
 * at the top of every patient-data route. It shipped with NO test of its own:
 * a grep of `apps/web/tests` for `auth-gate` found nothing, and the tenancy
 * test's header still says the 401 gate "is deliberately not landed". That is
 * the gap this file closes, at the level a unit test can hold cheaply:
 *
 *   1. the default is ENFORCE, and only the explicit opt-out opens it;
 *   2. the public allowlist is exact-match — a prefix match on `/api/evidence`
 *      would open `/api/evidence/private` the day someone adds it;
 *   3. EVERY route under src/app/api either calls `guard()` or is a named,
 *      justified exception. A new patient-data route cannot be added without
 *      a test failing until someone decides how it authenticates.
 *
 * WHAT THIS FILE CANNOT PROVE: the live 401 path. `cookies()` throws outside a
 * Next request scope, so `guard()` returns the anonymous principal for direct
 * handler invocation (by design — see auth-gate.ts). A 401 is therefore only
 * observable over a real HTTP request; that is exercised by the e2e suite with
 * `MEDISAATHI_AUTH_DEV_OPEN` unset. This file pins what is checkable without a
 * server.
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { authRequired, isPublicPath, roleAllows, CAPABILITY_ROLES } from "@/lib/auth-gate";

const API_DIR = join(import.meta.dir, "..", "src", "app", "api");

function routeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...routeFiles(full));
    else if (name === "route.ts") out.push(full);
  }
  return out;
}

/** `/api/queue/history/route.ts` -> `/api/queue/history`. */
function routePath(file: string): string {
  const rel = relative(API_DIR, file);
  const parts = rel.split(sep).slice(0, -1); // drop route.ts
  return "/api" + (parts.length ? "/" + parts.join("/") : "");
}

/**
 * Routes that do not call `guard()` and are NOT in the auth-gate allowlist.
 * Each entry is a decision with a reason, captured here so it is visible on the
 * diff and cannot be read as an oversight.
 */
const UNAUTHENTICATED_BY_DESIGN = new Map<string, string>([
  [
    "/api",
    "liveness message ('Hello, world!'); touches no data and no model",
  ],
  [
    "/api/evals",
    "documented unauthenticated in run-guard.ts: it exposes labelled eval " +
      "cases and runs the copilot eval suite; the single-flight + reuse guard " +
      "exists because it is unauthenticated. Not patient data.",
  ],
]);

describe("authRequired — the default is enforce", () => {
  test("unset means authentication is required", () => {
    const prev = process.env.MEDISAATHI_AUTH_DEV_OPEN;
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    try {
      expect(authRequired()).toBe(true);
    } finally {
      if (prev !== undefined) process.env.MEDISAATHI_AUTH_DEV_OPEN = prev;
    }
  });

  test("only the explicit value '1' opens the surface", () => {
    const prev = process.env.MEDISAATHI_AUTH_DEV_OPEN;
    try {
      process.env.MEDISAATHI_AUTH_DEV_OPEN = "1";
      expect(authRequired()).toBe(false);
      // a truthy-looking value that is not the documented opt-out must NOT open
      process.env.MEDISAATHI_AUTH_DEV_OPEN = "true";
      expect(authRequired()).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
      else process.env.MEDISAATHI_AUTH_DEV_OPEN = prev;
    }
  });
});

describe("isPublicPath — exact match, never a prefix", () => {
  test("the three documented public data-free routes are open", () => {
    expect(isPublicPath("/api/evidence")).toBe(true);
    expect(isPublicPath("/api/formulary/search")).toBe(true);
    expect(isPublicPath("/api/status")).toBe(true);
  });

  test("a subroute under a public path is NOT public", () => {
    // A prefix match on /api/evidence would open the next subroute anyone adds.
    expect(isPublicPath("/api/evidence/private")).toBe(false);
    expect(isPublicPath("/api/status/history")).toBe(false);
    expect(isPublicPath("/api/formulary/search/all")).toBe(false);
  });

  test("the auth prefix is open; look-alikes are not", () => {
    expect(isPublicPath("/api/auth/login")).toBe(true);
    expect(isPublicPath("/api/auth/logout")).toBe(true);
    expect(isPublicPath("/api/auth")).toBe(false);
    expect(isPublicPath("/api/authorize")).toBe(false);
  });

  test("patient-data routes are not public", () => {
    for (const p of [
      "/api/verify",
      "/api/plans",
      "/api/queue",
      "/api/doses/action",
      "/api/family",
      "/api/reminders",
      "/api/analytics",
      "/api/copilot",
      "/api/metrics",
      "/api/seed",
    ]) {
      expect(isPublicPath(p), `${p} must not be in the public allowlist`).toBe(false);
    }
  });
});

describe("route coverage — every API route authenticates or is named", () => {
  const files = routeFiles(API_DIR);
  const routes = files.map((f) => ({ file: f, path: routePath(f) }));

  test("the route scan is not vacuous", () => {
    // If the directory walk silently returned nothing, every assertion below
    // would pass over an empty list.
    expect(routes.length).toBeGreaterThan(15);
    expect(routes.map((r) => r.path)).toContain("/api/verify");
  });

  test("every non-public route calls guard()/guardWith() and honours its Response", () => {
    const offenders: string[] = [];
    for (const { file, path } of routes) {
      if (isPublicPath(path)) continue;
      if (UNAUTHENTICATED_BY_DESIGN.has(path)) continue;
      const src = readFileSync(file, "utf8");
      const callsGuard = /\bawait\s+guard(?:With)?\s*\(|<guard>|\bguard\s*\(/.test(src);
      const honoursRefusal = /\bisRefusal\s*\(|\binstanceof\s+Response\b/.test(src);
      if (!callsGuard) offenders.push(`${path}: does not call guard()`);
      else if (!honoursRefusal) offenders.push(`${path}: calls guard() but never narrows the Response`);
    }
    expect(offenders).toEqual([]);
  });

  test("every guarded route uses guardWith(capability) — not bare guard()", () => {
    // `guard()` only authenticates; `guardWith(capability)` also enforces that
    // the authenticated role may perform that class of action. A write route
    // reverting to bare guard() would silently reopen the role gap.
    const bare: string[] = [];
    for (const { file, path } of routes) {
      const src = readFileSync(file, "utf8");
      if (!/\bawait\s+guard\s*\(/.test(src)) continue;
      bare.push(path);
    }
    expect(bare).toEqual([]);
  });

  test("every route in the auth-gate allowlist actually exists", () => {
    // An allowlist entry for a route that does not exist is a stale grant: the
    // next person to add that path inherits a bypass.
    const paths = new Set(routes.map((r) => r.path));
    for (const p of ["/api/evidence", "/api/formulary/search", "/api/status"]) {
      expect(paths.has(p), `${p} is allowlisted in auth-gate but has no route file`).toBe(true);
    }
  });

  test("every unauthenticated-by-design exception still exists", () => {
    const paths = new Set(routes.map((r) => r.path));
    for (const p of UNAUTHENTICATED_BY_DESIGN.keys()) {
      expect(paths.has(p), `${p} is exceptional in this test but has no route file`).toBe(true);
    }
  });
});

describe("role policy � least privilege (provisional default)", () => {
  test("viewer can read but cannot write", () => {
    expect(roleAllows("viewer", "read")).toBe(true);
    expect(roleAllows("viewer", "care_write")).toBe(false);
    expect(roleAllows("viewer", "clinical_write")).toBe(false);
    expect(roleAllows("viewer", "admin")).toBe(false);
  });

  test("caregiver can do care writes but not clinical writes or admin", () => {
    expect(roleAllows("caregiver", "care_write")).toBe(true);
    expect(roleAllows("caregiver", "clinical_write")).toBe(false);
    expect(roleAllows("caregiver", "admin")).toBe(false);
  });

  test("clinician and reviewer can do clinical writes but not admin", () => {
    for (const r of ["clinician", "reviewer"] as const) {
      expect(roleAllows(r, "clinical_write")).toBe(true);
      expect(roleAllows(r, "admin")).toBe(false);
    }
  });

  test("owner and admin can do everything", () => {
    for (const r of ["owner", "admin"] as const) {
      for (const c of ["read", "care_write", "clinical_write", "admin"] as const) {
        expect(roleAllows(r, c), `${r} should allow ${c}`).toBe(true);
      }
    }
  });

  test("every role is covered by every capability set (no gaps, no unknown)", () => {
    const roles = ["owner", "admin", "clinician", "reviewer", "caregiver", "viewer"] as const;
    for (const c of Object.keys(CAPABILITY_ROLES) as (keyof typeof CAPABILITY_ROLES)[]) {
      for (const r of roles) {
        expect(typeof roleAllows(r, c)).toBe("boolean");
      }
    }
  });
});
