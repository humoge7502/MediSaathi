/**
 * The DECISION paths of the auth gate: 401, 403, fail-closed, dev-open.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * `docs/SECURITY_TEST_REPORT.md` named the gap: the 401 path of `guard()` and
 * the 403 path of `guardWith(capability)` had no automated test, because in a
 * plain `bun test` there is no Next request scope and `cookies()` throws —
 * `guard()` therefore returns the anonymous principal by design.
 *
 * `guard` and `guardWith` accept an injectable `GateDeps` (three I/O edges) so
 * these paths can be exercised with a simulated in-scope request. Production
 * code never passes the second argument; defaults are the real functions.
 *
 * This is a unit-level decision test. It does NOT replace an HTTP-level test of
 * a forged cookie — that still needs a live server — but it pins every branch
 * of the gate's own logic.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { guard, guardWith, isRefusal, type GateDeps } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

const ANON: Principal = {
  organizationId: "org_demo",
  userId: null,
  role: "owner",
  authenticated: false,
};

function deps(overrides: Partial<GateDeps> = {}): GateDeps & { calls: { required: number; anon: number } } {
  const calls = { required: 0, anon: 0 };
  return {
    calls,
    inRequestScope: async () => true,
    requirePrincipal: async () => {
      calls.required += 1;
      return null;
    },
    anonymous: async () => {
      calls.anon += 1;
      return ANON;
    },
    ...overrides,
  };
}

function who(role: Principal["role"]): Principal {
  return { organizationId: "org_demo", userId: "u1", role, authenticated: true };
}

const prevDevOpen = process.env.MEDISAATHI_AUTH_DEV_OPEN;
afterEach(() => {
  if (prevDevOpen === undefined) delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
  else process.env.MEDISAATHI_AUTH_DEV_OPEN = prevDevOpen;
});

async function bodyOf(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

describe("guard — the 401 path", () => {
  test("in request scope, no session -> 401 'authentication required'", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    const res = await guard(undefined, deps());
    expect(isRefusal(res)).toBe(true);
    const r = res as Response;
    expect(r.status).toBe(401);
    expect((await bodyOf(r)).error).toBe("authentication required");
  });

  test("a requirePrincipal that throws fails CLOSED to 401 (database error is not entitlement)", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    const d = deps({
      requirePrincipal: async () => {
        throw new Error("database locked");
      },
    });
    const res = await guard(undefined, d);
    expect(isRefusal(res)).toBe(true);
    expect((res as Response).status).toBe(401);
  });

  test("a principal with authenticated=false is refused with 401", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    const res = await guard(undefined, deps({ requirePrincipal: async () => ANON }));
    expect((res as Response).status).toBe(401);
  });

  test("a request id is echoed on the 401 response", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    const res = await guard("req-123", deps());
    expect((res as Response).headers.get("x-request-id")).toBe("req-123");
  });

  test("a valid authenticated principal is returned unchanged", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    const p = who("clinician");
    const res = await guard(undefined, deps({ requirePrincipal: async () => p }));
    expect(isRefusal(res)).toBe(false);
    expect(res).toBe(p);
  });
});

describe("guard — no-request-scope and dev-open comfort paths", () => {
  test("outside a request scope returns the anonymous principal without requiring a session", async () => {
    const d = deps({ inRequestScope: async () => false });
    const res = await guard(undefined, d);
    expect(isRefusal(res)).toBe(false);
    expect(res).toEqual(ANON);
    expect(d.calls.required).toBe(0);
  });

  test("MEDISAATHI_AUTH_DEV_OPEN=1 opens the surface as anonymous owner without requiring a session", async () => {
    process.env.MEDISAATHI_AUTH_DEV_OPEN = "1";
    const d = deps();
    const res = await guard(undefined, d);
    expect(res).toEqual(ANON);
    expect(d.calls.required).toBe(0);
  });
});

describe("guardWith — the 403 capability path", () => {
  test("a viewer is refused clinical_write with 403 'forbidden for this role'", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    const d = deps({ requirePrincipal: async () => who("viewer") });
    const res = await guardWith("clinical_write", undefined, d);
    expect(isRefusal(res)).toBe(true);
    const r = res as Response;
    expect(r.status).toBe(403);
    expect((await bodyOf(r)).error).toBe("forbidden for this role");
  });

  test("a viewer is refused care_write and admin too, but allowed read", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    for (const cap of ["care_write", "clinical_write", "admin"] as const) {
      const res = await guardWith(cap, undefined, deps({ requirePrincipal: async () => who("viewer") }));
      expect((res as Response).status, `viewer + ${cap}`).toBe(403);
    }
    const okRes = await guardWith("read", undefined, deps({ requirePrincipal: async () => who("viewer") }));
    expect(isRefusal(okRes)).toBe(false);
  });

  test("a caregiver may care_write but not clinical_write or admin", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    const cg = deps({ requirePrincipal: async () => who("caregiver") });
    expect(isRefusal(await guardWith("care_write", undefined, cg))).toBe(false);
    const cg2 = deps({ requirePrincipal: async () => who("caregiver") });
    expect((await guardWith("clinical_write", undefined, cg2) as Response).status).toBe(403);
    const cg3 = deps({ requirePrincipal: async () => who("caregiver") });
    expect((await guardWith("admin", undefined, cg3) as Response).status).toBe(403);
  });

  test("a clinician may clinical_write but not admin; an owner may everything", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    expect(isRefusal(await guardWith("clinical_write", undefined, deps({ requirePrincipal: async () => who("clinician") })))).toBe(false);
    expect((await guardWith("admin", undefined, deps({ requirePrincipal: async () => who("clinician") })) as Response).status).toBe(403);
    for (const cap of ["read", "care_write", "clinical_write", "admin"] as const) {
      expect(isRefusal(await guardWith(cap, undefined, deps({ requirePrincipal: async () => who("owner") }))), `owner + ${cap}`).toBe(false);
    }
  });

  test("an unauthenticated caller still gets 401, not 403 (auth runs first)", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    const res = await guardWith("admin", undefined, deps());
    expect((res as Response).status).toBe(401);
  });

  test("the request id is echoed on the 403 response", async () => {
    delete process.env.MEDISAATHI_AUTH_DEV_OPEN;
    const res = await guardWith("admin", "rid-9", deps({ requirePrincipal: async () => who("viewer") }));
    expect((res as Response).headers.get("x-request-id")).toBe("rid-9");
  });
});
