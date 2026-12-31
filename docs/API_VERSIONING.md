# API VERSIONING — the version contract on both tiers (P5-25)

**Document ID:** PLAT-API-001
**Date:** 2026-12-31
**Status:** version 1 is the current version on both tiers; version header and
`GET /api/version` implemented and tested. **No v2 exists and no deprecation has
happened.**

## The contract

| Tier | Versioned surface | Version signal |
|---|---|---|
| Python API (`apps/api`) | routers mounted under `/api/v1` (`api.router`, `judge.router`) | `x-medisaathi-api-version: 1` on **every** response, including 401/404/429 (set in the latency middleware in `app/main.py`) |
| Web API (`apps/web`) | the `/api/*` route set is version 1 | `x-medisaathi-api-version: 1` on every response built through `ok()` / `fail()` in `src/lib/api-helpers.ts`; also readable at **`GET /api/version`** → `{ apiVersion: "1", tier: "web" }` (public: a constant, no data) |

A client pins the version it was written against (header or `/api/version`) and
can detect a change without parsing payload shapes.

## Rules

1. **Additive changes do not bump the version** — a new optional field, a new
   route, a new enum value that old clients can ignore.
2. **A breaking change bumps the version.** The API tier moves to `/api/v2/…`
   routers; the web tier would move to `/api/v2/…` routes. The old surface stays
   documented and reachable for at least one release before removal.
3. The API-tier header is stamped on every response (including errors); the web
   header is stamped by `ok()`/`fail()`. Routes that build their own `Response`
   (the CSV/JSON exports, `/api/status`, middleware 401/429s) do not carry the
   web header — read `GET /api/version` for those.
4. No content negotiation, no date-based versioning, no deprecation header yet
   (nothing is deprecated).

## What exists today

- API tier: `/api/v1/consent`, `/api/v1/verify`, `/api/v1/evidence` … (see
  `apps/api/app/routers/api.py`), `/api/v1/judge/…`, plus unversioned operations
  endpoints `/healthz`, `/readyz`, `/metrics`, `/slo`, `/metrics.prometheus`.
- Web tier: `/api/version` (public); everything else is version 1 as above.
- Tests: `apps/api/tests/test_api_version.py` (3), `apps/web/tests/api-version.test.ts` (2).

## Not built

- No `/api/v2` and no migration story beyond the rules above.
- No automated check that a payload change is additive — the version rule is a
  review convention, not a schema-diff gate.
- The web header is not applied by middleware, so a route that bypasses
  `ok()`/`fail()` is not stamped (documented, not silently claimed).
