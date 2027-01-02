# AI_MODEL_REGISTER — required runtime pin; deployed values NOT populated

**Document ID:** AI-REG-001
**Version:** 1.1
**Date:** 2026-12-28
**Status:** **runtime model pin implemented; deployment model identifiers/versions not recorded**

> A model register pins *which* model produced output, so a result can be
> reproduced and a change detected. This file records what is *known from the
> code today* and states plainly what is not tracked. Deployment values must be
> supplied by the operator of the actual deployment; they are deliberately not
> guessed or invented here.

## Runtime pin contract (implemented 2026-12-28)

- Every web chat call — copilot, prescription extraction and the eval judge —
  requires `MEDISAATHI_AI_MODEL`. The value is validated in
  `apps/web/src/lib/ai/model-config.ts` against
  `^[A-Za-z0-9._:-]{1,80}$`.
- The exact identifier is sent in the provider request as the explicit `model`
  field. No web chat call silently falls back to the SDK/provider default.
- Unset or malformed values fail closed: extraction uses its deterministic
  splitter, the copilot returns `service_unavailable`, and the eval judge is
  unavailable. A failure event is recorded as `ConfigError` with code
  `AI_MODEL_UNSET` or `AI_MODEL_INVALID` and no model label.
- `MEDISAATHI_DISABLE_MODEL_EGRESS=1` stops all three chat paths, including the
  eval judge. `MEDISAATHI_AI_MODEL` is carried in `.env.example`,
  `apps/web/.env.example` and `docker-compose.yml`.

## Known model touchpoints (from code)

| Use | File | Provider/SDK | Model selection |
|---|---|---|---|
| Copilot answers | `apps/web/src/lib/ai/copilot.ts` | `z-ai-web-dev-sdk` (`ZAI.create()`) | `MEDISAATHI_AI_MODEL` required; explicit request `model`; unset/invalid ⇒ service unavailable |
| Prescription extraction (web) | `apps/web/src/lib/ai/extraction.ts` | `z-ai-web-dev-sdk` | `MEDISAATHI_AI_MODEL` required; explicit request `model`; unset/invalid ⇒ deterministic fallback |
| Copilot evaluation | `apps/web/src/lib/ai/evals.ts` | `z-ai-web-dev-sdk` | `MEDISAATHI_AI_MODEL` required; explicit request `model` + egress guard; unset/invalid ⇒ judge unavailable |
| Vision / API tier perception | `apps/api/app/vision.py` | OpenAI-compatible endpoint | `MEDISAATHI_VISION_MODEL` env (example: `gemini-2.0-flash`), `MEDISAATHI_VISION_BASE_URL` |

Kill switch: `MEDISAATHI_DISABLE_MODEL_EGRESS=1` disables outbound model calls
in copilot, extraction and the eval judge.
Circuit breaker: `modelBreaker` (threshold 3, cooldown 30 s) in `breaker.ts`.

## What each register entry must record (when populated)

- entry id; model name + version/hash; provider; endpoint; purpose (extraction / explanation / eval only);
- prompt/template version; structured-output schema version; evaluation dataset version;
- date first used, date retired; owner; known limitations;
- statement that **no model is used to make a final medication-safety decision**.

## Honest gaps

- No deployment model identifier, version/hash, provider contract, prompt
  template version or evaluation-dataset version is recorded for the
  `z-ai-web-dev-sdk` calls. The runtime code now refuses an unpinned call, but
  populating these deployment values requires the actual deployment
  configuration.
- No evaluation result in this repository is clinical evidence; none may be
  described as clinical performance.
- No model is used to make a final medication-safety decision; deterministic
  rules and human review remain the decision path.
