/**
 * Privacy-safe AI failure logging (Phase Six — docs/AI_FAILURE_HANDLING.md).
 *
 * WHY AN ALLOWLIST, NOT A REDACTOR. A redactor guesses which substrings are
 * patient data; this module never accepts free text in the first place. The
 * input type has no `message`, `question`, `answer`, `text` or `rawText`
 * field, `sanitizeAiFailure` copies only the fields listed below, and anything
 * else on the object is ignored. Stored provenance is therefore: stage,
 * provider, model (pattern-checked), error NAME, error CODE, breaker state and
 * a bounded latency — never prompt, answer, prescription text or a provider
 * response body.
 *
 * A logging write must never break the request or the deterministic fallback:
 * `recordAiFailure` swallows its own errors (the catch has no log of the
 * thrown value, which could carry provider text). If a failure cannot be
 * recorded that is a monitoring gap (reported in the docs as unmonitored), not
 * a reason to change a verdict or fail a verification.
 */
import { db } from "@/lib/db";

export type AiFailureStage = "extraction" | "copilot" | "evals";

export interface AiFailureInput {
  stage: AiFailureStage | string;
  /** The thrown value, if any. Only `name` and `code` are read (pattern-checked). */
  error?: unknown;
  latencyMs?: number;
  organizationId?: string | null;
  provider?: string;
  model?: string | null;
  breakerState?: string | null;
}

export interface SanitizedAiFailure {
  organizationId: string | null;
  stage: string;
  provider: string;
  model: string | null;
  errorName: string;
  errorCode: string | null;
  breakerState: string | null;
  latencyMs: number;
}

const STAGES: ReadonlySet<string> = new Set(["extraction", "copilot", "evals"]);
const SAFE_NAME = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
const SAFE_CODE = /^[A-Z0-9_]{1,40}$/;
const SAFE_MODEL = /^[A-Za-z0-9._:-]{1,80}$/;
const SAFE_PROVIDER = /^[a-z][a-z0-9_-]{0,30}$/;
const BREAKER_STATES: ReadonlySet<string> = new Set(["closed", "open", "half_open"]);
const MAX_LATENCY_MS = 600_000;

/** Pure allowlist copy. Every out-of-pattern value becomes a safe default/null. */
export function sanitizeAiFailure(input: AiFailureInput): SanitizedAiFailure {
  const err =
    input.error && typeof input.error === "object"
      ? (input.error as { name?: unknown; code?: unknown })
      : null;
  const errorName =
    typeof err?.name === "string" && SAFE_NAME.test(err.name) ? err.name : "Error";
  const errorCode =
    typeof err?.code === "string" && SAFE_CODE.test(err.code) ? err.code : null;
  const rawLatency =
    typeof input.latencyMs === "number" && Number.isFinite(input.latencyMs) ? input.latencyMs : 0;
  const latencyMs = Math.max(0, Math.min(MAX_LATENCY_MS, Math.round(rawLatency)));
  const organizationId =
    typeof input.organizationId === "string" &&
    input.organizationId.length > 0 &&
    input.organizationId.length <= 64
      ? input.organizationId
      : null;
  const stage = typeof input.stage === "string" && STAGES.has(input.stage) ? input.stage : "other";
  const provider =
    typeof input.provider === "string" && SAFE_PROVIDER.test(input.provider)
      ? input.provider
      : "zai";
  const model =
    typeof input.model === "string" && SAFE_MODEL.test(input.model) ? input.model : null;
  const breakerState =
    typeof input.breakerState === "string" && BREAKER_STATES.has(input.breakerState)
      ? input.breakerState
      : null;
  return { organizationId, stage, provider, model, errorName, errorCode, breakerState, latencyMs };
}

/**
 * Persist one sanitized failure event. Swallows write errors deliberately: a
 * failure to log must not break the deterministic fallback or the request.
 */
export async function recordAiFailure(input: AiFailureInput): Promise<void> {
  try {
    await db.aiFailureEvent.create({ data: sanitizeAiFailure(input) });
  } catch {
    // Monitoring gap only — never let a log write change a safety path. The
    // caught value is not logged because it might echo provider text.
  }
}

/** The configured model label for failure events, if one is set. Unset → null. */
export function configuredModelLabel(): string | null {
  const raw = process.env.MEDISAATHI_AI_MODEL;
  return typeof raw === "string" && SAFE_MODEL.test(raw) ? raw : null;
}

export interface AiFailureView {
  id: string;
  organizationId: string | null;
  stage: string;
  provider: string;
  model: string | null;
  errorName: string;
  errorCode: string | null;
  breakerState: string | null;
  latencyMs: number;
  createdAt: string;
}

/** Recent failures for one organisation (or the unattributed bucket), newest first. */
export async function listAiFailures(
  organizationId: string | null,
  limit = 50,
): Promise<AiFailureView[]> {
  const take = Number.isSafeInteger(limit) ? Math.min(200, Math.max(1, limit)) : 50;
  const rows = await db.aiFailureEvent.findMany({
    where: { organizationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });
  return rows.map((row) => ({
    id: row.id,
    organizationId: row.organizationId,
    stage: row.stage,
    provider: row.provider,
    model: row.model,
    errorName: row.errorName,
    errorCode: row.errorCode,
    breakerState: row.breakerState,
    latencyMs: row.latencyMs,
    createdAt: row.createdAt.toISOString(),
  }));
}
