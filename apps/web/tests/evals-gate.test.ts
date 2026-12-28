/**
 * `POST /api/evals` — the cost gate (threat T14).
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * Every other route on this surface answers a question about stored data, so
 * the worst outcome of an authentication gap is disclosure. `/api/evals` is
 * different: one POST buys roughly 20 copilot calls plus 20 rubric-judge calls
 * and is allowed 300 seconds. `run-guard.ts` bounds how *often* that is paid; it
 * never bounded *who* may pay it. The route is now an `admin` capability, and
 * this file pins the two things a reviewer cannot see by inspection:
 *
 *   1. ORDER — authorisation happens before the body is read, so an anonymous
 *      caller cannot make the handler allocate a buffer, and certainly cannot
 *      reach a model.
 *   2. ZERO SPEND ON REFUSAL — a refused POST buys exactly zero model calls.
 *      That is asserted against a counting injected suite, not inferred from
 *      the status code: a future refactor could authenticate, refuse, and still
 *      have run the suite in a `finally`.
 *
 * The injection seam (`EvalsPostDeps`) exists so this file does not have to
 * replace the auth-gate module with a test stub. A module-level mock leaks
 * across test files in the same Bun process and turns unrelated route tests
 * into 401s; this seam has no such blast radius.
 *
 * `GET` is deliberately still public — it returns the published, labelled case
 * list and spends nothing. Pinning that here stops the gate from silently
 * spreading to the judge-facing evidence surface.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GET, POST } from "@/app/api/evals/route";

const URL_EVALS = "http://localhost/api/evals";
const post = (body: unknown = {}) =>
  new Request(URL_EVALS, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const unauthorized = () =>
  new Response(JSON.stringify({ ok: false, error: "authentication required" }), {
    status: 401,
    headers: { "content-type": "application/json" },
  });

const admin = async () => ({
  organizationId: "org_gate",
  userId: "usr_gate",
  role: "admin" as const,
  authenticated: true,
});

const noAudit = async () => {};

/** Counts model calls; throws so an authorised call honestly answers 500. */
function countingSuite() {
  const counter = { calls: 0 };
  const runEval = async () => {
    counter.calls += 1;
    throw new Error("suite reached");
  };
  return { counter, runEval };
}

describe("eval run — threat T14 cost gate", () => {
  test("an unauthenticated POST is refused and buys zero model calls", async () => {
    const { counter, runEval } = countingSuite();
    const res = await POST(post(), undefined, {
      authorize: async () => unauthorized(),
      runEval,
      audit: noAudit,
    });
    expect(res.status).toBe(401);
    const json = (await res.json()) as { ok: boolean };
    expect(json.ok).toBe(false);
    expect(counter.calls).toBe(0);
  });

  test("a refused POST does not read the body (no buffer, no model)", async () => {
    const { counter, runEval } = countingSuite();
    const res = await POST(post({ force: "not-a-boolean" }), undefined, {
      authorize: async () => unauthorized(),
      runEval,
      audit: noAudit,
    });
    expect(res.status).toBe(401);
    expect(counter.calls).toBe(0);
  });

  test("a forbidden role is refused and buys zero model calls", async () => {
    const { counter, runEval } = countingSuite();
    const res = await POST(post(), undefined, {
      authorize: async () => new Response("forbidden", { status: 403 }),
      runEval,
      audit: noAudit,
    });
    expect(res.status).toBe(403);
    expect(counter.calls).toBe(0);
  });

  test("an authorised POST reaches the suite exactly once", async () => {
    const { counter, runEval } = countingSuite();
    const res = await POST(post(), undefined, {
      authorize: admin,
      runEval,
      audit: noAudit,
    });
    // The injected suite throws, so the honest answer is a 500 that says
    // nothing was recorded as a result — never a fabricated report.
    expect(res.status).toBe(500);
    expect(counter.calls).toBe(1);
  });

  test("GET stays public: the labelled case list costs no model call", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; data: { n: number } };
    expect(json.ok).toBe(true);
    expect(json.data.n).toBeGreaterThan(0);
  });
});

describe("eval run — the ordering law, read from source", () => {
  const src = readFileSync(join(import.meta.dir, "..", "src", "app", "api", "evals", "route.ts"), "utf8");

  test("the route gates with the admin capability, not bare authentication", () => {
    expect(src).toContain('guardWith("admin")');
  });

  test("authorisation comes before the request body is read", () => {
    const gate = src.indexOf('await guardWith("admin")');
    const read = src.indexOf("await readJson");
    expect(gate).toBeGreaterThan(-1);
    expect(read).toBeGreaterThan(-1);
    expect(gate).toBeLessThan(read);
  });

  test("the refusal is returned, not swallowed", () => {
    expect(src).toContain("isRefusal(principal)");
  });
});
