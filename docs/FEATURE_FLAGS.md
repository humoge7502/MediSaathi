# FEATURE FLAGS — per-organisation flags with a code catalogue (P5-23)

**Document ID:** PLAT-FF-001
**Date:** 2026-12-31
**Status:** implemented and tested — API and the **Feature flags** card in the Team tab (P5-34); one real consumer.

> **What this is.** A per-organisation boolean flag with a code-defined
> catalogue. Two rules keep it honest: **only keys in the catalogue** can be
> stored (unknown is 400, reads false), and a **`planned`** flag names a
> behaviour that does not exist yet and **can never be enabled** (422) — a flag
> cannot pretend a feature exists.

## Catalogue (code, `src/lib/feature-flags.ts`)

| Key | State | Default | Consumer / meaning |
|---|---|---|---|
| `follow_ups.create` | available | **on** | `createFollowUp` refuses new tasks (403) when off; existing follow-ups stay readable and resolvable |
| `caregiver_notifications` | planned | off | NOT BUILT — no email delivery; cannot be enabled |
| `consent_enforcement` | planned | off | NOT BUILT — consent records are informational; cannot be enabled |
| `branch_scoped_access` | planned | off | NOT BUILT — branch assignment is a reporting label; cannot be enabled |

## API

| Method + path | Capability | Notes |
|---|---|---|
| `GET /api/feature-flags` | `admin` | catalogue with the effective value per flag: `{ key, state, description, defaultEnabled, enabled, overridden, updatedById, updatedByRole, updatedAt }` |
| `POST /api/feature-flags` | `admin` | `{ key, enabled }` → `{ flag }`; unknown key 400, non-boolean 400, enabling a planned flag **422** |

- Effective value = organisation row if present, else the catalogue default;
  planned or unknown keys always read `false`.
- Each change upserts `FeatureFlag` (`@@unique([organizationId, key])`) and
  writes `feature_flag.updated` with `{ key, enabled }` only.
- `isFeatureEnabled(organizationId, key)` is the read path for code.

## Not built

- The **Feature flags** card (P5-34) lists the catalogue with each flag's effective value (`Enabled`/`Disabled`, default or organisation override, state) and an Enable/Disable button for `available` flags only; planned flags cannot be enabled; a non-admin role does not see the card (the admin-only fetch fails and the card is not drawn); there is no separate Settings screen.
- No percentage rollouts, user targeting or expiry dates — organisation-level
  booleans only.
- No flag evaluation caching; each read is one query.
