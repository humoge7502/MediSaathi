/**
 * Web-tier model pin (AI governance, 2026-12-28).
 *
 * The z-ai SDK accepts an explicit `model` field. Before this module the web
 * calls omitted it and silently used the SDK/provider default, so the same
 * prompt could be answered by a different model across deploys. Every
 * copilot, extraction and eval-judge call now requires this pin; unset or
 * malformed values throw a ConfigError instead of falling back to a default.
 *
 * The pin is a model identifier, not a credential. It is validated against a
 * narrow character set because it is also persisted in failure logs.
 */
export const AI_MODEL_ENV = "MEDISAATHI_AI_MODEL";
const SAFE_MODEL = /^[A-Za-z0-9._:-]{1,80}$/;

export type ModelPinErrorCode = "AI_MODEL_UNSET" | "AI_MODEL_INVALID";

export class ModelPinError extends Error {
  readonly code: ModelPinErrorCode;

  constructor(code: ModelPinErrorCode) {
    super(
      code === "AI_MODEL_UNSET"
        ? "AI model is not pinned: MEDISAATHI_AI_MODEL is unset or empty"
        : "MEDISAATHI_AI_MODEL is not a valid model identifier",
    );
    this.name = "ConfigError";
    this.code = code;
  }
}

export function isSafeModelLabel(value: unknown): value is string {
  return typeof value === "string" && SAFE_MODEL.test(value);
}

export function configuredModelLabel(): string | null {
  const raw = process.env[AI_MODEL_ENV];
  return isSafeModelLabel(raw) ? raw : null;
}

export function requireConfiguredModel(): string {
  const raw = process.env[AI_MODEL_ENV];
  if (typeof raw !== "string" || raw.length === 0) throw new ModelPinError("AI_MODEL_UNSET");
  if (!SAFE_MODEL.test(raw)) throw new ModelPinError("AI_MODEL_INVALID");
  return raw;
}
