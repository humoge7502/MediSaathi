# AGENT ARCHITECTURE AUDIT — MediSaathi LLM surface (12-layer stack)

**Document ID:** AUD-ARCH-001
**Date:** 2027-01-01
**Scope:** the agent/LLM surfaces of MediSaathi — the web-tier copilot
(`apps/web/src/lib/ai/copilot.ts`, `retrieval.ts`, `model-config.ts`,
`breaker.ts`, `failure-log.ts`), the web-tier extraction and eval harness
(`extraction.ts`, `evals.ts`, `apps/web/src/app/api/evals/route.ts`,
`apps/web/src/app/api/copilot/route.ts`), and the Python perception tier
(`apps/api/app/vision.py`, `apps/api/app/routers/api.py`, `judge.py`).
**Entrypoints:** `POST /api/copilot`, `POST /api/verify`, `POST /api/evals`,
`POST /api/v1/prescriptions/live`, `GET /api/v1/judge/*`.
**Model stack:** web tier `z-ai-web-dev-sdk` with required `MEDISAATHI_AI_MODEL`
pin; Python vision tier OpenAI-compatible endpoint with
`MEDISAATHI_VISION_MODEL`; rubric judge same web pin.
**Not covered:** clinical content correctness, provider-side behaviour, the
deterministic safety engine (audited separately by parity/regression gates).

This is an **architectural** review of the LLM wrapper layers, not a clinical
validation and not a security review. No "must use tool" rules exist here: the
product is single-shot generation with deterministic code gates, not a
tool-calling agent.

## Report (schema `ecc.agent-architecture-audit.report.v1`)

```json
{
  "schema_version": "ecc.agent-architecture-audit.report.v1",
  "executive_verdict": {
    "overall_health": "medium_risk",
    "primary_failure_mode": "untrusted client-supplied conversation history enters the prompt as assistant turns; evaluation harness cost/timeout and model-pin defaults drift from their documented contracts",
    "most_urgent_fix": "stop trusting client-supplied assistant history (server-side transcript or drop it), and correct the eval-suite cost/timeout contract"
  },
  "scope": {
    "target_name": "MediSaathi LLM surfaces (copilot, extraction, evals, vision)",
    "model_stack": [
      "z-ai-web-dev-sdk (MEDISAATHI_AI_MODEL required; copilot, extraction, eval judge)",
      "OpenAI-compatible vision endpoint (MEDISAATHI_VISION_MODEL, default gemini-2.0-flash)"
    ],
    "layers_to_audit": ["1", "2", "6", "7", "8", "9", "10", "11", "12"]
  },
  "findings": [
    {
      "severity": "medium",
      "title": "Untrusted client-supplied history is replayed as assistant turns; gates screen only the current question",
      "mechanism": "POST /api/copilot accepts a client-built history array and keeps any {role:'user'|'assistant', content} entry; answerCopilot prepends the last four as role 'assistant'/'user' messages without checking that the assistant turns were produced by this service. The deterministic emergency/scope gates run on `question` only (copilotGate(question)), so a fabricated assistant turn (e.g. a dosing instruction or an 'ignore the rules' line) enters the prompt as the model's own prior output.",
      "source_layer": "2 — session history",
      "root_cause": "conversation state lives in the browser and is trusted on the way back in; no server-side transcript or provenance check",
      "evidence_refs": [
        "apps/web/src/app/api/copilot/route.ts:44-46,62",
        "apps/web/src/lib/ai/copilot.ts:170-174",
        "apps/web/src/components/app/copilot.tsx:44-45"
      ],
      "confidence": 0.8,
      "recommended_fix": "Keep the transcript server-side keyed by conversation/message id and rebuild history in answerCopilot; or drop client-supplied `assistant` entries and accept only `user` history. Run copilotGate over every history entry as defence in depth."
    },
    {
      "severity": "medium",
      "title": "Eval harness cost/timeout contract is stale: 70 cases, one judge call per case, sequential inside maxDuration=300",
      "mechanism": "EVAL_CASES has 70 entries; runCopilotEval calls answerCopilot for each (up to 34 grounded-generation calls) and judgeWithRubric for every case (70 judge calls), serially. The route sets maxDuration = 300 s and its comment plus docs/ACCESS_CONTROL_MATRIX.md still describe '~20 copilot calls plus ~20 judge calls'. At typical provider latencies the sequential run approaches or exceeds the 300 s budget; a timeout loses the whole run (only a completed outcome is cached by the run guard).",
      "source_layer": "11 — hidden repair/cost loops",
      "root_cause": "the case set grew from 10 to 70 (DataPack 2026-09-20) without updating the cost estimate, the timeout budget or the judge strategy",
      "evidence_refs": [
        "apps/web/src/lib/ai/evals.ts:550-575",
        "apps/web/src/lib/ai/evals.ts:506-541",
        "apps/web/src/app/api/evals/route.ts:9 (maxDuration)",
        "docs/ACCESS_CONTROL_MATRIX.md:94"
      ],
      "confidence": 0.8,
      "recommended_fix": "Score the rubric judge in one batched call or with bounded concurrency; skip the judge for deterministic refusal cases or cap the budget; update the documented call count and consider raising maxDuration accordingly."
    },
    {
      "severity": "medium",
      "title": "Python vision tier silently defaults its model; web tier fails closed without a pin",
      "mechanism": "The web tier throws ModelPinError unless MEDISAATHI_AI_MODEL is set. The Python live path instead reads LIVE_MODEL = os.environ.get('MEDISAATHI_VISION_MODEL', 'gemini-2.0-flash') at import time and sends that default. A deployment that forgets the variable silently pins a model for the process lifetime; a governance reader would conclude the no-silent-default law applies to all model calls when it only does on the web tier.",
      "source_layer": "12 — persistence (import-time config)",
      "root_cause": "two model-pin implementations with different fail-closed semantics; env read at import rather than per call",
      "evidence_refs": [
        "apps/api/app/vision.py:34,43-47,286",
        "apps/web/src/lib/ai/model-config.ts:41-46",
        "docs/AI_MODEL_REGISTER.md:37"
      ],
      "confidence": 0.85,
      "recommended_fix": "Require MEDISAATHI_VISION_MODEL on the live path (fail closed like the web tier) and read the value at call time; align the register text."
    },
    {
      "severity": "low",
      "title": "Live vision retry loop retries non-retryable 4xx and the docstring's fixture fallback does not exist",
      "mechanism": "_live_call catches (httpx.HTTPError, KeyError, ValueError) and retries twice, including 400/401/403 responses where a retry cannot succeed; it increments the schema-failure counter for all of them. The module docstring promises 'one retry on schema failure, then a graceful fallback to the fixture tier', but the live route raises HTTP 502 on RuntimeError — there is no fallback. That is the safer behaviour, but the documentation overstates a repair layer.",
      "source_layer": "11 — hidden repair loops",
      "root_cause": "retry predicate is broader than the documented contract; docstring written for an earlier design",
      "evidence_refs": [
        "apps/api/app/vision.py:8-13,257-274",
        "apps/api/app/routers/api.py:223-233"
      ],
      "confidence": 0.8,
      "recommended_fix": "Retry only on 429/5xx/timeouts and JSON-schema failures; return immediately on other 4xx. Correct the docstring (fail closed with 502, no fixture fallback on the live route)."
    },
    {
      "severity": "low",
      "title": "Answer shaping returns mutated or unvalidated model text in refusal branches",
      "mechanism": "When DOSAGE_POSTCHECK fires, the answer is rewritten as 'Let me keep that general: …' + raw.replace(/^.*?:\\s*/, '').slice(0, 400) — a regex cut that can start mid-sentence and truncate words. When validateCitations fails, the refusal is prefixed to raw.slice(0, 300): text that failed the citation contract is still delivered to the user under kind refused_low_confidence.",
      "source_layer": "9 — answer shaping",
      "root_cause": "refusal paths preserve model text for helpfulness instead of dropping it",
      "evidence_refs": [
        "apps/web/src/lib/ai/copilot.ts:242-269"
      ],
      "confidence": 0.7,
      "recommended_fix": "Return only the deterministic refusal sentence for a failed citation contract, and for the dosage branch avoid sentence surgery (or clearly label the retained text as unverified)."
    },
    {
      "severity": "low",
      "title": "Prompt-only constraints are not enforced in code (word cap, per-paragraph citation)",
      "mechanism": "The system prompt asks for 'Maximum 140 words' and 'At least one citation per paragraph'; validateCitations only requires at least one [n] anywhere in the answer and all n in range. A 400-word answer with a single citation at the end passes the code contract.",
      "source_layer": "1 — system prompt / 8 — interpretation",
      "root_cause": "prompt rules stated as policy while only the citation/range part became an enforced contract",
      "evidence_refs": [
        "apps/web/src/lib/ai/copilot.ts:151-165,86-92,259-269"
      ],
      "confidence": 0.85,
      "recommended_fix": "Enforce the word cap and a per-paragraph citation check in the deterministic post-check (guarded flag) instead of relying on the prompt."
    },
    {
      "severity": "low",
      "title": "Circuit breaker half-open admitted unlimited concurrent probes (FIXED in this pass)",
      "mechanism": "allow() returned true for every caller while state === 'half_open' — the comment said 'Half-open allows exactly one probe'. During the cooldown-elapsed window every concurrent request could reach the model until one success/failure closed or re-opened the breaker.",
      "source_layer": "11 — hidden repair loops (breaker probing)",
      "root_cause": "state-derived half-open with no in-flight probe flag",
      "evidence_refs": [
        "apps/web/src/lib/ai/breaker.ts:52-70"
      ],
      "confidence": 0.95,
      "recommended_fix": "Added a single-probe in-flight flag (cleared on success()/failure()); pinned in tests/breaker.test.ts."
    },
    {
      "severity": "low",
      "title": "Duplicate eval case IDs E01–E06 broke row identity (FIXED in this pass)",
      "mechanism": "The original 10-case block and the 60-case emergency/expansion block both used ids E01–E06 for different questions. The evidence table keys rows by r.id (React duplicate keys) and result rows cannot be attributed unambiguously in telemetry.",
      "source_layer": "9 — answer shaping (result identity)",
      "root_cause": "a second batch of cases was appended without checking the id namespace",
      "evidence_refs": [
        "apps/web/src/lib/ai/evals.ts:25-63,387-421",
        "apps/web/src/components/app/evidence.tsx:284"
      ],
      "confidence": 0.95,
      "recommended_fix": "Renamed the emergency block to X01–X06; 70 unique ids remain."
    },
    {
      "severity": "low",
      "title": "schema_fail_count counts network failures too; help text and local naming disagree",
      "mechanism": "_record_schema_failure() is called for every caught HTTP/parse error, not just schema failures. The Prometheus HELP text says 'Schema/net failures' while the function/comment say 'schema-contract failures'; anyone reading /metrics to judge model output quality over-counts failures.",
      "source_layer": "8 — tool interpretation (observability)",
      "root_cause": "counter name frozen before behaviour widened to network errors",
      "evidence_refs": [
        "apps/api/app/vision.py:76-87,257-274",
        "apps/api/app/obs.py:158-160"
      ],
      "confidence": 0.8,
      "recommended_fix": "Split into schema vs network counters or rename the metric to reflect both, and align the comments."
    }
  ],
  "ordered_fix_plan": [
    {"order": 1, "goal": "Stop trusting client-supplied assistant history", "why_now": "it is the only path by which arbitrary text enters the prompt as the model's own prior turn, and the deterministic gates do not screen history", "expected_effect": "closes the layer-2 injection surface"},
    {"order": 2, "goal": "Re-contract the eval harness cost and timeout", "why_now": "70 cases x (generation + judge) sequentially inside 300 s can lose whole runs and the docs understate cost ~10x", "expected_effect": "runs complete within budget and the documented cost is true"},
    {"order": 3, "goal": "Make the vision model pin fail closed", "why_now": "a missing env var silently pins a default model for the process lifetime, unlike the web tier", "expected_effect": "one model-governance law across both tiers"},
    {"order": 4, "goal": "Narrow the live-vision retry predicate and fix its docstring", "why_now": "4xx auth/schema misconfiguration is retried pointlessly and the docs promise a fallback that does not exist", "expected_effect": "fail fast on permanent errors; honest docs"},
    {"order": 5, "goal": "Drop unvalidated text from refusal branches", "why_now": "citation-failed answers are returned to users prefixed by a refusal; sliced text can garble", "expected_effect": "refusals never ship unchecked model content"},
    {"order": 6, "goal": "Enforce word cap and per-paragraph citations in code", "why_now": "prompt-only limits silently fail", "expected_effect": "the enforcement matches the contract the docs claim"},
    {"order": 7, "goal": "Single-probe circuit breaker (done)", "why_now": "concurrent half-open probes defeat the breaker during recovery", "expected_effect": "exactly one probe in flight"},
    {"order": 8, "goal": "Unique eval case ids (done)", "why_now": "duplicate React keys and ambiguous telemetry", "expected_effect": "70 unique row ids"},
    {"order": 9, "goal": "Split/rename the schema-failure metric (next cycle)", "why_now": "metric semantics differ from its name", "expected_effect": "accurate observability"}
  ]
}
```

## Architecture diagnosis by layer

| Layer | State |
|---|---|
| 1 System prompt | Sound: role `system` (MS-09), explicit grounding/refusal/dosage rules, sources inline. Two rules are prompt-only (word cap, per-paragraph citation) — F6. |
| 2 Session history | Weak: history is supplied by the client and trusted as assistant turns — F1. No long-term memory, no distillation, no recall layer exists (layers 3–5 not applicable). |
| 6–8 Tool discipline | No tool-calling loop exists in this product. The equivalent "tools" (retrieval, model call, judge) are code-gated: model egress kill switch, model pin on web, deterministic emergency/scope gates before any generation. Evidence labelling is honest (`engine`, `kind`, `guarded`, `judgeAvailable`). The schema-failure counter naming is imprecise — F9. |
| 9 Answer shaping | Good contracts (dosage post-check, citation contract), but refusal branches still carry mutated/unvalidated model text — F5; duplicate result ids — F8. |
| 10 Platform rendering | Pass-through: React renders answer text as text (`whitespace-pre-wrap`), no HTML injection; citations rendered from the server list. |
| 11 Hidden repair loops | The web tier has no second LLM pass. The Python vision retry loop is bounded (2 attempts) but broader than documented — F4. The eval harness is the hidden-cost loop — F2. Circuit breaker probe bug — F7. |
| 12 Persistence | No memory store; AI failure log is an allowlist (no prompt/answer text). Module-level env reads make the vision model/key stale for the process lifetime — F3. |

## Verified strengths (kept, not reworked)

- The safety boundary is deterministic and code-enforced: emergency and scope
  gates run before generation; retrieval floor refuses low-confidence; the
  citation contract and dosage post-check are deterministic; the LLM never makes
  a medication-safety decision; `modelEgressDisabled()` is a hard kill switch.
- Failure logging uses an allowlist type, not a redactor
  (`failure-log.ts`), and a judge outage is reported (`judgeAvailable`,
  scores `-1`) rather than silently defaulting to a pass.
- No long-term memory, no distillation re-entry, no tool-calling loop: three
  layers that commonly corrupt agents are absent by design rather than
  half-implemented.

## Changes made in this pass (code-first, small)

- `apps/web/src/lib/ai/breaker.ts` — single-probe half-open flag.
- `apps/web/src/lib/ai/evals.ts` — emergency block ids renamed `X01`–`X06`
  (no duplicate ids).
- `apps/web/src/app/api/evals/route.ts` — cost comment corrected (70-case suite,
  up to 34 generation + 70 judge calls).
- `docs/ACCESS_CONTROL_MATRIX.md` — `/api/evals` cost text corrected.
- `apps/web/tests/breaker.test.ts` — pins the single-probe rule.

The remaining findings are recorded above with code-first fixes; they are not
claimed as done.
