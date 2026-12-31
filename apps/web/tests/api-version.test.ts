/**
 * Web API version contract (P5-25).
 *
 * Pins: ok()/fail() stamp `x-medisaathi-api-version: 1` on every response they
 * build (status parameter preserved), and GET /api/version answers the version
 * and tier as a public route.
 */
import { describe, expect, test } from "bun:test";
import { API_VERSION_HEADER, WEB_API_VERSION, fail, ok } from "@/lib/api-helpers";

describe("web API version contract", () => {
  test("ok() and fail() stamp the version header; value is 1", async () => {
    expect(WEB_API_VERSION).toBe("1");
    const okRes = ok({ hello: "world" });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get(API_VERSION_HEADER)).toBe("1");
    expect(await okRes.json()).toEqual({ ok: true, data: { hello: "world" } });

    const created = ok({ id: 1 }, 201);
    expect(created.status).toBe(201);
    expect(created.headers.get(API_VERSION_HEADER)).toBe("1");

    const failRes = fail("nope", 418);
    expect(failRes.status).toBe(418);
    expect(failRes.headers.get(API_VERSION_HEADER)).toBe("1");
    expect(await failRes.json()).toEqual({ ok: false, error: "nope" });
  });

  test("GET /api/version answers the version and tier", async () => {
    const route = await import("@/app/api/version/route");
    const res = await route.GET();
    expect(res.status).toBe(200);
    expect(res.headers.get(API_VERSION_HEADER)).toBe("1");
    expect(await res.json()).toEqual({ ok: true, data: { apiVersion: "1", tier: "web" } });
  });
});
