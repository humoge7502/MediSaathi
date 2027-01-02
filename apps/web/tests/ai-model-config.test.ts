/**
 * Web-tier AI model pin (AI governance, 2026-12-28).
 *
 * The SDK will happily use its provider default when `model` is omitted. That
 * is not a reproduceable AI system: the same prompt could hit a different
 * model after a provider-side change. These tests pin the fail-closed contract
 * and check that every web chat call site actually passes the configured model
 * and keeps the egress kill switch.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AI_MODEL_ENV,
  ModelPinError,
  configuredModelLabel,
  requireConfiguredModel,
} from "@/lib/ai/model-config";

const AI_DIR = join(import.meta.dir, "..", "src", "lib", "ai");
const ORIGINAL = process.env[AI_MODEL_ENV];

function setPin(value: string | undefined) {
  if (value === undefined) delete process.env[AI_MODEL_ENV];
  else process.env[AI_MODEL_ENV] = value;
}

function pinError(value: string | undefined): ModelPinError {
  setPin(value);
  try {
    requireConfiguredModel();
  } catch (error) {
    if (error instanceof ModelPinError) return error;
    throw error;
  }
  throw new Error("requireConfiguredModel returned without a configured model");
}

afterEach(() => {
  setPin(ORIGINAL);
});

describe("web AI model pin", () => {
  test("accepts a safe explicit model identifier", () => {
    setPin("zai-model-2026.1");
    expect(configuredModelLabel()).toBe("zai-model-2026.1");
    expect(requireConfiguredModel()).toBe("zai-model-2026.1");
  });

  test("missing pin is a configuration error, not an unpinned call", () => {
    setPin(undefined);
    expect(configuredModelLabel()).toBeNull();
    const error = pinError(undefined);
    expect(error).toBeInstanceOf(ModelPinError);
    expect(error.name).toBe("ConfigError");
    expect(error.code).toBe("AI_MODEL_UNSET");
  });

  test("empty is unset; malformed values are invalid", () => {
    expect(pinError("").code).toBe("AI_MODEL_UNSET");
    for (const value of ["model with spaces", "x".repeat(81), "bad/slash", "semi;colon"]) {
      const error = pinError(value);
      expect(error).toBeInstanceOf(ModelPinError);
      expect(error.code).toBe("AI_MODEL_INVALID");
    }
    setPin("model with spaces");
    expect(configuredModelLabel()).toBeNull();
  });

  test("every web chat call site passes the pinned model and keeps the egress guard", () => {
    for (const file of ["copilot.ts", "extraction.ts", "evals.ts"]) {
      const src = readFileSync(join(AI_DIR, file), "utf8");
      expect(src, file).toContain("requireConfiguredModel");
      expect(src, file).toMatch(/modelEgressDisabled\(\)/);
      const calls = [...src.matchAll(/chat\.completions\.create\(\{([\s\S]*?)\}\);/g)];
      expect(calls.length, file).toBe(1);
      expect(calls[0][1], file).toMatch(/\bmodel\b\s*,/);
    }
  });
});
