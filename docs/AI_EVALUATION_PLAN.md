# AI_EVALUATION_PLAN — pointer to the canonical evaluation plan

**Document ID:** AI-PTR-001
**Date:** 2026-12-27

**The canonical AI evaluation plan is `docs/ai/AI_EVALUATION.md`.** This file
exists so the mandated path resolves and adds nothing new.

Current evaluation surface in code: labelled copilot cases
(`apps/web/src/lib/ai/evals.ts`), the eval route `GET/POST /api/evals`
(GET public case list; POST authenticated `admin` run with single-flight and
reuse guard), golden tests `apps/web/tests/copilot.test.ts`, and
the deterministic engine corpus (`eval/parity/golden.json`, v13). Evaluation
results are **engineering regression evidence only**: a model or retrieval
benchmark is **not** clinical performance and must never be described as such.
Effectiveness in clinical use has not been studied.
