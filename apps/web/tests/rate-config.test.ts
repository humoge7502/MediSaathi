/**
 * Configuration and key-derivation contract for the optional shared web-tier
 * rate limiter (SEC-005 / TD-18). Kept separate from the DB-backed store test
 * so the configuration matrix runs without Prisma.
 */
import { describe, expect, test } from "bun:test";
import {
  RATE_KEY_MIN_SECRET,
  rateBucket,
  sharedRateConfig,
} from "@/lib/rate-config";

describe("sharedRateConfig", () => {
  test("default is the existing in-memory limiter", () => {
    const cfg = sharedRateConfig({});
    expect(cfg.enabled).toBe(false);
    expect(cfg.secret).toBeNull();
    expect(cfg.reason).toBe("store-not-sqlite");
  });

  test("sqlite without a long enough secret stays disabled and says why", () => {
    for (const secret of ["", "short", "a".repeat(RATE_KEY_MIN_SECRET - 1)]) {
      const cfg = sharedRateConfig({
        MEDISAATHI_RATE_STORE: "sqlite",
        MEDISAATHI_RATE_KEY_SECRET: secret,
      });
      expect(cfg.enabled).toBe(false);
      expect(cfg.secret).toBeNull();
      expect(cfg.reason).toBe("secret-too-short");
    }
  });

  test("sqlite with a deployment secret of at least 16 characters is enabled", () => {
    const secret = "x".repeat(RATE_KEY_MIN_SECRET);
    const cfg = sharedRateConfig({
      MEDISAATHI_RATE_STORE: "sqlite",
      MEDISAATHI_RATE_KEY_SECRET: secret,
    });
    expect(cfg.enabled).toBe(true);
    expect(cfg.secret).toBe(secret);
    expect(cfg.reason).toBe("enabled");
  });

  test("mode is trimmed and case-folded; other stores stay disabled", () => {
    const secret = "rate-config-test-secret";
    expect(
      sharedRateConfig({ MEDISAATHI_RATE_STORE: " SQLite ", MEDISAATHI_RATE_KEY_SECRET: secret }).enabled,
    ).toBe(true);
    expect(
      sharedRateConfig({ MEDISAATHI_RATE_STORE: "redis", MEDISAATHI_RATE_KEY_SECRET: secret }).enabled,
    ).toBe(false);
  });
});

describe("rateBucket", () => {
  test("is deterministic HMAC output and never contains the raw key", () => {
    const secret = "bucket-test-secret";
    const raw = "w:203.0.113.7:clinic-test";
    const a = rateBucket(raw, secret);
    const b = rateBucket(raw, secret);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain(raw);
    expect(a).not.toContain("203.0.113.7");
  });

  test("changes with the secret so a leaked bucket cannot be reused across deployments", () => {
    const raw = "r:203.0.113.7";
    expect(rateBucket(raw, "secret-one-123456")).not.toBe(rateBucket(raw, "secret-two-123456"));
  });
});
