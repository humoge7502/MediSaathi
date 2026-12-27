# AI_GOVERNANCE — what the AI layer may and may not do

**Document ID:** AI-GOV-001
**Version:** 1.0
**Date:** 2026-12-27
**Canonical long-form:** `docs/ai/AI_EVALUATION.md`

> **The law that dominates everything here: the model reads, the rules decide.**
> The deterministic safety engine (`apps/api/app/safety/*`,
> `apps/web/src/lib/safety/*`) is the only thing that produces a safety verdict.
> The AI layer may extract and explain; it must never decide medication safety.

## 1. What the AI layer may do

- Extract prescription text into structured fields (perception), with per-field confidence.
- Identify missing fields; summarise patient-provided information.
- Translate / explain an output the deterministic engine already produced (copilot,
  grounded in retrieved knowledge chunks with citation).
- Assist administrative workflows.

## 2. What the AI layer must never do

- Approve medication safety or override a deterministic rule.
- Invent missing prescription information or create unsupported dosage instructions.
- Suppress a contraindication/interaction, or convert uncertain input into a definitive answer.
- Set the verdict. The verdict is `assemble()` (API) / `runSafetyPlane` (web) only.

## 3. How the separation is implemented

| Concern | Implementation |
|---|---|
| Deterministic verdict | safety engine + verdict assembly; no model call in the decision path |
| Confidence gating | below-threshold fields → confirm queue / refusal; human confirmation required |
| Population gate (H-09) | refuses before any finding, both tiers |
| Copilot grounding | answers restricted to retrieved knowledge chunks; retrieval-quality threshold with refusal; scope refusal for out-of-scope questions; prompt-injection tests |
| Model egress kill switch | `MEDISAATHI_DISABLE_MODEL_EGRESS=1` hard-disables outbound model calls |
| Model unavailability | circuit breaker (`modelBreaker`, threshold 3, cooldown 30 s) + safe fallback (`service_unavailable` surfaced separately from "low confidence") |
| Structured outputs | JSON/schema-constrained extraction; output validation |
| Evaluation | labelled eval cases (`apps/web/src/lib/ai/evals.ts`), golden copilot tests (`tests/copilot.test.ts`), eval API route `/api/evals` |

## 4. Honest state

- **No model register exists** with pinned versions (`docs/AI_MODEL_REGISTER.md`
  is a template recording that). `z-ai-web-dev-sdk` is used by `copilot.ts`,
  `extraction.ts`, `evals.ts`; the API's vision uses a configurable
  OpenAI-compatible model (`MEDISAATHI_VISION_MODEL`, e.g. `gemini-2.0-flash`).
- **No model benchmark is clinical performance.** Eval numbers are
  engineering regression evidence only.
- Emergency-escalation wording has not been clinically reviewed.
- No AI-specific regulatory claim; general regulatory status is open (HRD-13).
