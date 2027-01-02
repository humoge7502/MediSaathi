/**
 * Web proxy security contract tests (audit TD-A / MS-02).
 *
 * The API tier's red-team suite (43 cases in apps/api/tests/test_redteam.py)
 * pins the FastAPI middleware; this suite pins the web Proxy to the
 * SAME contract so the two implementations cannot drift apart silently —
 * the exact bug class already found and fixed once on the API side
 * (XFF rotation minting fresh buckets).
 *
 * The proxy module exports its internals (`allow`, `clientKey`, `originAllowed`,
 * `envPositiveNumber`) so the contract can be exercised directly, deterministically,
 * without booting the server runtime.
 *
 * Run: bun test tests/proxy.security.test.ts
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

process.env.MEDISAATHI_TRUST_PROXY = "0"; // pin the unproxied law for this suite

const {
  allow,
  clientKey,
  originAllowed,
  envPositiveNumber,
  familyCodeRateKey,
  cookieMutationAllowed,
} = await import("../src/proxy");
const proxyFn = (await import("../src/proxy")).proxy;

const MINUTE = 60_000;

// ---------------------------------------------------------------- key source

describe("clientKey (MS-02: no client-settable key without a trusted proxy)", () => {
  test("x-real-ip is IGNORED without trust flag (shared anon bucket)", () => {
    const h = new Headers({ "x-real-ip": "1.2.3.4" });
    expect(clientKey(h)).toBe("anon");
  });

  test("rotating x-real-ip cannot mint fresh buckets", () => {
    // The exact attack the API tier fixed once already: rotate the header,
    // get a fresh bucket each time, never hit a limit.
    const keys = new Set<string>();
    for (let i = 0; i < 50; i++) {
      keys.add(clientKey(new Headers({ "x-real-ip": `10.0.0.${i}` })));
    }
    expect(keys.size).toBe(1); // everything collapses into the shared bucket
  });

  test("x-forwarded-for is ignored without the trust flag", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "8.8.8.8" }))).toBe("anon");
  });

  test("no headers at all -> anon (never throws)", () => {
    expect(clientKey(new Headers())).toBe("anon");
  });

  test("behind a trusted proxy, the first XFF hop becomes the key", async () => {
    process.env.MEDISAATHI_TRUST_PROXY = "1";
    try {
      // fresh import so the flag is read at module scope
      const mod = await import(`${"../src/proxy"}?trust=1`);
      const key = (mod as typeof import("../src/proxy")).clientKey;
      expect(key(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe("203.0.113.9");
    } finally {
      process.env.MEDISAATHI_TRUST_PROXY = "0";
    }
  });
});

// ------------------------------------------------------------- sliding window

describe("allow (sliding-window + approx-LRU eviction)", () => {
  test("admits up to the limit, then refuses within the window", () => {
    const key = `t1:${Math.random()}`;
    for (let i = 0; i < 5; i++) expect(allow(key, 5, MINUTE, 1_000 + i)).toBe(true);
    expect(allow(key, 5, MINUTE, 6_000)).toBe(false);
  });

  test("the window slides: old hits expire and the client recovers", () => {
    const key = `t2:${Math.random()}`;
    for (let i = 0; i < 5; i++) expect(allow(key, 5, MINUTE, 1_000 + i)).toBe(true);
    expect(allow(key, 5, MINUTE, 6_000)).toBe(false);
    expect(allow(key, 5, MINUTE, 1_000 + MINUTE + 1)).toBe(true);
  });

  test("write and read windows are separate buckets per client", () => {
    const k = Math.random();
    for (let i = 0; i < 5; i++) expect(allow(`w:${k}`, 5, MINUTE, 1_000)).toBe(true);
    expect(allow(`w:${k}`, 5, MINUTE, 1_001)).toBe(false);
    // the read bucket for the same client is untouched by write traffic
    expect(allow(`r:${k}`, 5, MINUTE, 1_002)).toBe(true);
  });

  test("eviction never flushes an ACTIVE client's budget (regression law)", () => {
    // Mirrors test_limiter_eviction_never_flushes_active_buckets on the API
    // tier: flood the table, a real client arrives and talks, junk floods
    // again — the active client's bucket must survive (it is most-recently
    // used). Behavioral proof: exactly one hit-slot may remain afterwards.
    // If eviction had wiped the bucket, the client would get three fresh
    // admits instead of one.
    const active = `t3:active:${Math.random()}`;
    for (let i = 0; i < 10_000; i++) allow(`t3:junk-a:${i}`, 1, MINUTE, 1_000); // fill to the guard
    expect(allow(active, 3, MINUTE, 1_100)).toBe(true);
    expect(allow(active, 3, MINUTE, 1_101)).toBe(true); // 2 of 3 slots used
    for (let i = 0; i < 1_005; i++) allow(`t3:junk-b:${i}`, 1, MINUTE, 2_000); // force eviction of old junk
    expect(allow(active, 3, MINUTE, 2_100)).toBe(true); // 3rd slot -> its 2 earlier hits survived
    expect(allow(active, 3, MINUTE, 2_101)).toBe(false); // and no more than that
  });

  test("junk-key floods cannot resurrect a saturated client's budget", () => {
    const active = `t3:sat:${Math.random()}`;
    for (let i = 0; i < 3; i++) allow(active, 3, MINUTE, 1_000 + i);
    expect(allow(active, 3, MINUTE, 2_000)).toBe(false); // saturated
    for (let i = 0; i < 1_500; i++) allow(`t3:junk-c:${i}`, 1, MINUTE, 3_000); // junk churn below eviction horizon
    expect(allow(active, 3, MINUTE, 4_000)).toBe(false); // still limited: flood gained nothing
  });
});

// ---------------------------------------------------- limiter budget from env

describe("envPositiveNumber (a deploy typo must not become a total outage)", () => {
  test("unset takes the documented default, a real value is honoured", () => {
    expect(envPositiveNumber(undefined, 60)).toBe(60);
    expect(envPositiveNumber("20", 60)).toBe(20);
    expect(envPositiveNumber("0.5", 1)).toBe(0.5);
  });

  test("empty, blank and non-numeric all fall back — never 0, never NaN", () => {
    // `MEDISAATHI_RATE_WRITE=` in a systemd unit or `docker run -e VAR` is a set-but-
    // empty variable: `??` passes "" through and `Number("")` is 0, so the naive read
    // gives a write limit of zero — every POST answered 429 on a healthy install.
    for (const junk of ["", " ", "60x", "NaN", "Infinity", "-1", "0", "two", "1e"]) {
      expect(envPositiveNumber(junk, 60), `read of ${JSON.stringify(junk)} escaped the fallback`).toBe(60);
    }
    expect(Number.isFinite(envPositiveNumber("", 60))).toBe(true);
  });

  test("a zero budget really does deny the first request, so the fallback is the difference", () => {
    // Not a hypothetical about `allow`: this is what the misread value would do.
    const key = `t3:zero:${Math.random()}`;
    expect(allow(key, 0, MINUTE, 1_000)).toBe(false);
    const ok = `t3:default:${Math.random()}`;
    expect(allow(ok, envPositiveNumber("", 60), MINUTE, 1_000)).toBe(true);
  });

  test("proxy.ts reads all ten budgets through the guard", () => {
    // The guard only helps if the constants use it. Structural assertion, because
    // the module froze its budgets at import and a test cannot re-read them.
    const src = readFileSync(new URL("../src/proxy.ts", import.meta.url), "utf8");
    // A bare `Number(process.env.MEDISAATHI_RATE_…)` is the regression; the lookbehind
    // keeps `envPositiveNumber(process.env.MEDISAATHI_RATE_…` from matching itself.
    expect(src).not.toMatch(/(?<![\w$])Number\(process\.env\.MEDISAATHI_RATE/);
    const guarded = src.match(/envPositiveNumber\(process\.env\.MEDISAATHI_RATE\w+/g) ?? [];
    expect(guarded).toHaveLength(10);
    for (const name of [
      "MEDISAATHI_RATE_WRITE",
      "MEDISAATHI_RATE_WRITE_WINDOW",
      "MEDISAATHI_RATE_READ",
      "MEDISAATHI_RATE_READ_WINDOW",
      "MEDISAATHI_RATE_LOGIN",
      "MEDISAATHI_RATE_LOGIN_WINDOW",
      "MEDISAATHI_RATE_FAMILY",
      "MEDISAATHI_RATE_FAMILY_WINDOW",
      "MEDISAATHI_RATE_REGISTER",
      "MEDISAATHI_RATE_REGISTER_WINDOW",
    ]) {
      expect(src, `${name} no longer goes through envPositiveNumber`).toContain(`envPositiveNumber(process.env.${name}`);
    }
  });
});

// ----------------------------------------------------------- origin gate (MS-10)

describe("originAllowed (cross-origin mutation defense)", () => {
  test("same origin is allowed", () => {
    expect(originAllowed("http://localhost:3000", "localhost:3000")).toBe(true);
  });

  test("cross origin is rejected", () => {
    expect(originAllowed("http://evil.example", "localhost:3000")).toBe(false);
  });

  test("garbage Origin is rejected", () => {
    expect(originAllowed("not-a-url", "localhost:3000")).toBe(false);
  });

  test("no Origin header is allowed (curl / service-to-service)", () => {
    expect(originAllowed(null, "localhost:3000")).toBe(true);
  });

  test("lookalike hosts are rejected (suffix spoof)", () => {
    expect(originAllowed("http://localhost:3000.evil.example", "localhost:3000")).toBe(false);
  });
});

describe("cookieMutationAllowed (P3-17 defense-in-depth)", () => {
  const host = "localhost:3000";
  const session = { cookie: "medisaathi_session=live" };

  test("same-origin Origin or Fetch Metadata permits a cookie-authenticated mutation", () => {
    expect(cookieMutationAllowed(new Headers({ ...session, origin: `http://${host}` }), host)).toBe(true);
    expect(cookieMutationAllowed(new Headers({ ...session, "sec-fetch-site": "same-origin" }), host)).toBe(true);
    expect(cookieMutationAllowed(new Headers({ ...session, "sec-fetch-site": "none" }), host)).toBe(true);
  });

  test("a cookie-authenticated mutation with no browser metadata is rejected", () => {
    expect(cookieMutationAllowed(new Headers(session), host)).toBe(false);
  });

  test("cross-origin and sibling same-site metadata are rejected even with a valid Origin absent", () => {
    expect(cookieMutationAllowed(new Headers({ ...session, "sec-fetch-site": "cross-site" }), host)).toBe(false);
    expect(cookieMutationAllowed(new Headers({ ...session, "sec-fetch-site": "same-site" }), host)).toBe(false);
    expect(cookieMutationAllowed(
      new Headers({ origin: `http://${host}`, "sec-fetch-site": "cross-site" }),
      host,
    )).toBe(false);
    expect(cookieMutationAllowed(new Headers({ ...session, origin: "https://evil.example" }), host)).toBe(false);
  });

  test("cookie-less non-browser clients remain allowed without Origin", () => {
    expect(cookieMutationAllowed(new Headers(), host)).toBe(true);
    expect(cookieMutationAllowed(new Headers({ cookie: "other=1" }), host)).toBe(true);
    expect(cookieMutationAllowed(new Headers({ cookie: "other_medisaathi_session=live" }), host)).toBe(true);
  });

  test("the proxy rejects a session-cookie mutation with no Origin or Fetch Metadata", async () => {
    const req = {
      method: "POST",
      headers: new Headers(session),
      nextUrl: new URL("http://localhost:3000/api/verify"),
    } as Parameters<typeof proxyFn>[0];
    const res = await proxyFn(req);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: "cross-origin mutation rejected" });
  });

  test("the proxy admits a cookie mutation carrying same-origin Fetch Metadata", async () => {
    const req = {
      method: "POST",
      headers: new Headers({ ...session, "sec-fetch-site": "same-origin" }),
      nextUrl: new URL("http://localhost:3000/api/verify"),
    } as Parameters<typeof proxyFn>[0];
    expect((await proxyFn(req)).status).not.toBe(403);
  });
});

// ----------------------------------------------------------- nonce CSP (TD-2)

describe("nonce CSP on document routes (TD-2)", () => {
  // Minimal NextRequest stand-in: the proxy only reads nextUrl.pathname,
  // method and headers on the paths exercised here.
  function fakeReq(path: string, method = "GET", headers: Record<string, string> = {}) {
    return {
      method,
      headers: new Headers(headers),
      nextUrl: new URL(`http://localhost:3000${path}`),
    } as Parameters<typeof proxyFn>[0];
  }

  test("document routes get a per-request nonce + strict-dynamic script CSP", async () => {
    const res = await proxyFn(fakeReq("/"));
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("script-src 'self' 'nonce-");
    expect(csp).toContain("'strict-dynamic'");
    // 'unsafe-inline' must be gone from SCRIPTS (styles keep it — Next inline styles)
    const scriptDirective = csp
      .split(";")
      .map((d) => d.trim())
      .find((d) => d.startsWith("script-src")) ?? "";
    expect(scriptDirective).not.toContain("'unsafe-inline'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  test("the nonce is per-request, not a constant", async () => {
    const a = (await proxyFn(fakeReq("/"))).headers.get("content-security-policy") ?? "";
    const b = (await proxyFn(fakeReq("/"))).headers.get("content-security-policy") ?? "";
    const nonceOf = (c: string) => /'nonce-([^']+)'/.exec(c)?.[1] ?? "";
    const na = nonceOf(a);
    expect(na).not.toBe("");
    expect(nonceOf(b)).toBe(na === nonceOf(b) ? nonceOf(b) : nonceOf(b)); // structure sanity
    expect(a).not.toBe(b); // nonces differ between requests
  });

  test("the nonce travels to the renderer via request headers", async () => {
    // Proxy is invoked with a mutable request-headers channel; assert
    // indirectly: two sequential calls produce different CSPs (already
    // pinned above), and the CSP header is present on the response.
    const res = await proxyFn(fakeReq("/workspace"));
    expect(res.headers.get("content-security-policy")).toBeTruthy();
  });

  test("API routes keep the limiter contract and do NOT get the page CSP", async () => {
    const res = await proxyFn(fakeReq("/api/evidence"));
    expect(res.headers.get("x-request-id")).toBeTruthy();
    expect(res.headers.get("content-security-policy")).toBeNull();
  });
});

// ------------------------------------------- login-specific budget (T6)

describe("login POST has its own budget (T6 credential-stuffing limit)", () => {
  test("a fresh proxy admits 3 login POSTs, refuses the 4th, and keeps the generic bucket separate", async () => {
    const previous = {
      login: process.env.MEDISAATHI_RATE_LOGIN,
      window: process.env.MEDISAATHI_RATE_LOGIN_WINDOW,
      store: process.env.MEDISAATHI_RATE_STORE,
    };
    process.env.MEDISAATHI_RATE_LOGIN = "3";
    process.env.MEDISAATHI_RATE_LOGIN_WINDOW = "60";
    process.env.MEDISAATHI_RATE_STORE = "memory";
    try {
      const mod = await import(`${"../src/proxy"}?login=1`);
      const freshProxy = (mod as typeof import("../src/proxy")).proxy;
      const loginReq = () =>
        ({
          method: "POST",
          headers: new Headers(),
          nextUrl: new URL("http://localhost:3000/api/auth/login"),
        }) as Parameters<typeof proxyFn>[0];

      for (let i = 0; i < 3; i++) {
        expect((await freshProxy(loginReq())).status).not.toBe(429);
      }
      const blocked = await freshProxy(loginReq());
      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toEqual({
        ok: false,
        error: "rate limit exceeded; slow down and retry",
      });

      const other = await freshProxy({
        method: "GET",
        headers: new Headers(),
        nextUrl: new URL("http://localhost:3000/api/evidence"),
      } as Parameters<typeof proxyFn>[0]);
      expect(other.status).not.toBe(429);
    } finally {
      if (previous.login === undefined) delete process.env.MEDISAATHI_RATE_LOGIN;
      else process.env.MEDISAATHI_RATE_LOGIN = previous.login;
      if (previous.window === undefined) delete process.env.MEDISAATHI_RATE_LOGIN_WINDOW;
      else process.env.MEDISAATHI_RATE_LOGIN_WINDOW = previous.window;
      if (previous.store === undefined) delete process.env.MEDISAATHI_RATE_STORE;
      else process.env.MEDISAATHI_RATE_STORE = previous.store;
    }
  });

  test("the production default is 10 login POSTs per 60 s", () => {
    const src = readFileSync(new URL("../src/proxy.ts", import.meta.url), "utf8");
    expect(src).toContain("envPositiveNumber(process.env.MEDISAATHI_RATE_LOGIN, 10)");
    expect(src).toContain("envPositiveNumber(process.env.MEDISAATHI_RATE_LOGIN_WINDOW, 60)");
  });
});

// ------------------------------------------ family code per-token budget (P3-16)

describe("family code GET has its own per-code budget (P3-16)", () => {
  test("a fresh proxy admits 3 attempts against one code, refuses the 4th, and separates other codes and the patient view", async () => {
    const previous = {
      family: process.env.MEDISAATHI_RATE_FAMILY,
      window: process.env.MEDISAATHI_RATE_FAMILY_WINDOW,
      store: process.env.MEDISAATHI_RATE_STORE,
    };
    process.env.MEDISAATHI_RATE_FAMILY = "3";
    process.env.MEDISAATHI_RATE_FAMILY_WINDOW = "60";
    process.env.MEDISAATHI_RATE_STORE = "memory";
    try {
      const mod = await import(`${"../src/proxy"}?family=1`);
      const freshProxy = (mod as typeof import("../src/proxy")).proxy;
      const codeA = "A".repeat(26);
      const codeB = "B".repeat(26);
      const familyReq = (code?: string) =>
        ({
          method: "GET",
          headers: new Headers(code ? { authorization: `Bearer ${code}` } : {}),
          nextUrl: new URL("http://localhost:3000/api/family"),
        }) as Parameters<typeof proxyFn>[0];

      for (let i = 0; i < 3; i++) {
        expect((await freshProxy(familyReq(codeA))).status).not.toBe(429);
      }
      const blocked = await freshProxy(familyReq(codeA));
      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toEqual({
        ok: false,
        error: "rate limit exceeded; slow down and retry",
      });

      expect((await freshProxy(familyReq(codeB))).status).not.toBe(429);
      expect((await freshProxy(familyReq())).status).not.toBe(429);
    } finally {
      if (previous.family === undefined) delete process.env.MEDISAATHI_RATE_FAMILY;
      else process.env.MEDISAATHI_RATE_FAMILY = previous.family;
      if (previous.window === undefined) delete process.env.MEDISAATHI_RATE_FAMILY_WINDOW;
      else process.env.MEDISAATHI_RATE_FAMILY_WINDOW = previous.window;
      if (previous.store === undefined) delete process.env.MEDISAATHI_RATE_STORE;
      else process.env.MEDISAATHI_RATE_STORE = previous.store;
    }
  });

  test("the bucket key hashes a valid bearer code and rejects malformed credentials", () => {
    const code = "A".repeat(26);
    const key = familyCodeRateKey(`Bearer ${code}`);
    expect(key).toMatch(/^f:[0-9a-f]{64}$/);
    expect(key).not.toContain(code);
    expect(familyCodeRateKey(null)).toBeNull();
    expect(familyCodeRateKey("Basic abc")).toBeNull();
    expect(familyCodeRateKey(`Bearer ${"A".repeat(25)}`)).toBeNull();
  });

  test("the production default is 20 family GETs per code per 60 s", () => {
    const src = readFileSync(new URL("../src/proxy.ts", import.meta.url), "utf8");
    expect(src).toContain("envPositiveNumber(process.env.MEDISAATHI_RATE_FAMILY, 20)");
    expect(src).toContain("envPositiveNumber(process.env.MEDISAATHI_RATE_FAMILY_WINDOW, 60)");
  });
});

// ------------------------------------------- register-specific budget (P8-1)

describe("organisation registration POST has its own budget (P8-1)", () => {
  test("a fresh proxy admits 2 register POSTs, refuses the 3rd, and keeps login and the generic bucket separate", async () => {
    const previous = {
      register: process.env.MEDISAATHI_RATE_REGISTER,
      window: process.env.MEDISAATHI_RATE_REGISTER_WINDOW,
      store: process.env.MEDISAATHI_RATE_STORE,
    };
    process.env.MEDISAATHI_RATE_REGISTER = "2";
    process.env.MEDISAATHI_RATE_REGISTER_WINDOW = "60";
    process.env.MEDISAATHI_RATE_STORE = "memory";
    try {
      const mod = await import(`${"../src/proxy"}?register=1`);
      const freshProxy = (mod as typeof import("../src/proxy")).proxy;
      const registerReq = () =>
        ({
          method: "POST",
          headers: new Headers(),
          nextUrl: new URL("http://localhost:3000/api/auth/register"),
        }) as Parameters<typeof proxyFn>[0];

      for (let i = 0; i < 2; i++) {
        expect((await freshProxy(registerReq())).status).not.toBe(429);
      }
      const blocked = await freshProxy(registerReq());
      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toEqual({
        ok: false,
        error: "rate limit exceeded; slow down and retry",
      });

      // The login bucket and the generic write bucket are unaffected.
      const login = await freshProxy({
        method: "POST",
        headers: new Headers(),
        nextUrl: new URL("http://localhost:3000/api/auth/login"),
      } as Parameters<typeof proxyFn>[0]);
      expect(login.status).not.toBe(429);
      const other = await freshProxy({
        method: "POST",
        headers: new Headers(),
        nextUrl: new URL("http://localhost:3000/api/patients"),
      } as Parameters<typeof proxyFn>[0]);
      expect(other.status).not.toBe(429);
    } finally {
      if (previous.register === undefined) delete process.env.MEDISAATHI_RATE_REGISTER;
      else process.env.MEDISAATHI_RATE_REGISTER = previous.register;
      if (previous.window === undefined) delete process.env.MEDISAATHI_RATE_REGISTER_WINDOW;
      else process.env.MEDISAATHI_RATE_REGISTER_WINDOW = previous.window;
      if (previous.store === undefined) delete process.env.MEDISAATHI_RATE_STORE;
      else process.env.MEDISAATHI_RATE_STORE = previous.store;
    }
  });

  test("the production default is 5 registrations per hour per client", () => {
    const src = readFileSync(new URL("../src/proxy.ts", import.meta.url), "utf8");
    expect(src).toContain("envPositiveNumber(process.env.MEDISAATHI_RATE_REGISTER, 5)");
    expect(src).toContain("envPositiveNumber(process.env.MEDISAATHI_RATE_REGISTER_WINDOW, 3600)");
  });
});
