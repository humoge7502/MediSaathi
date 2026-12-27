# AI_MODEL_REGISTER — templates for every model in the path (register NOT populated)

**Document ID:** AI-REG-001
**Version:** 1.0
**Date:** 2026-12-27
**Status:** **incomplete — no pinned model-version register exists**

> A model register pins *which* model produced output, so a result can be
> reproduced and a change detected. This file records what is *known from the
> code today* and states plainly what is not tracked. It is deliberately not
> filled with guesses.

## Known model touchpoints (from code)

| Use | File | Provider/SDK | Model selection |
|---|---|---|---|
| Copilot answers | `apps/web/src/lib/ai/copilot.ts` | `z-ai-web-dev-sdk` (`ZAI.create()`) | not pinned in code/env; SDK default |
| Prescription extraction (web) | `apps/web/src/lib/ai/extraction.ts` | `z-ai-web-dev-sdk` | not pinned in code/env; SDK default |
| Copilot evaluation | `apps/web/src/lib/ai/evals.ts` | `z-ai-web-dev-sdk` | not pinned |
| Vision / API tier perception | `apps/api/app/vision.py` | OpenAI-compatible endpoint | `MEDISAATHI_VISION_MODEL` env (example: `gemini-2.0-flash`), `MEDISAATHI_VISION_BASE_URL` |

Kill switch: `MEDISAATHI_DISABLE_MODEL_EGRESS=1` disables outbound model calls.
Circuit breaker: `modelBreaker` (threshold 3, cooldown 30 s) in `breaker.ts`.

## What each register entry must record (when populated)

- entry id; model name + version/hash; provider; endpoint; purpose (extraction / explanation / eval only);
- prompt/template version; structured-output schema version; evaluation dataset version;
- date first used, date retired; owner; known limitations;
- statement that **no model is used to make a final medication-safety decision**.

## Honest gaps

- No pinned model identifier, provider contract or model-version tracking is
  recorded for the `z-ai-web-dev-sdk` calls.
- No evaluation result in this repository is clinical evidence; none may be
  described as clinical performance.
- Populating this register is an engineering task that needs the
  deployment's actual provider configuration; it cannot be invented here.
