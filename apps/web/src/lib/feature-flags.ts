/**
 * Feature flags (Phase Five G platform foundation, tracker P5-23).
 *
 * A flag is a per-organisation boolean with a code-defined catalogue. Two rules
 * keep the mechanism honest:
 *
 *  - only keys in FEATURE_FLAG_CATALOG can be stored or read; an unknown key
 *    is a 400 and reads as disabled;
 *  - a "planned" flag names a behaviour that does not exist yet and can never
 *    be enabled (422) — a flag cannot pretend a feature exists.
 *
 * "available" flags have a real consumer in the code. The one implemented
 * consumer is `follow_ups.create` (createFollowUp refuses new tasks when it is
 * disabled; existing follow-ups stay readable and resolvable).
 */
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { roleAllows } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export class FeatureFlagError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "FeatureFlagError";
    this.status = status;
  }
}

export interface FlagDefinition {
  key: string;
  state: "available" | "planned";
  /** Effective value when the organisation has no row of its own. */
  defaultEnabled: boolean;
  description: string;
}

export const FEATURE_FLAG_CATALOG: Record<string, FlagDefinition> = {
  "follow_ups.create": {
    key: "follow_ups.create",
    state: "available",
    defaultEnabled: true,
    description:
      "Clinicians can create new follow-up tasks (P5-20). When disabled, POST /api/follow-ups refuses new tasks; existing follow-ups stay readable and resolvable.",
  },
  caregiver_notifications: {
    key: "caregiver_notifications",
    state: "planned",
    defaultEnabled: false,
    description: "Caregiver follow-up notifications — NOT BUILT: there is no email delivery. Cannot be enabled.",
  },
  consent_enforcement: {
    key: "consent_enforcement",
    state: "planned",
    defaultEnabled: false,
    description: "Consent-gated access enforcement — NOT BUILT (consent records are informational). Cannot be enabled.",
  },
  branch_scoped_access: {
    key: "branch_scoped_access",
    state: "planned",
    defaultEnabled: false,
    description: "Branch-scoped access restriction — NOT BUILT (branch assignment is a reporting label). Cannot be enabled.",
  },
};

export interface FlagView {
  key: string;
  state: "available" | "planned";
  description: string;
  defaultEnabled: boolean;
  /** Effective value for this organisation. */
  enabled: boolean;
  /** True when an organisation row exists (even if it equals the default). */
  overridden: boolean;
  updatedById: string | null;
  updatedByRole: string | null;
  updatedAt: string | null;
}

function requireAdmin(principal: Principal): void {
  if (!roleAllows(principal.role, "admin")) {
    throw new FeatureFlagError("forbidden for this role", 403);
  }
}

/** Effective value of a flag for an organisation. Unknown or planned → false. */
export async function isFeatureEnabled(organizationId: string, key: string): Promise<boolean> {
  const def = FEATURE_FLAG_CATALOG[key];
  if (!def || def.state !== "available") return false;
  const row = await db.featureFlag.findUnique({
    where: { organizationId_key: { organizationId, key } },
    select: { enabled: true },
  });
  return row ? row.enabled : def.defaultEnabled;
}

async function views(organizationId: string): Promise<FlagView[]> {
  const rows = await db.featureFlag.findMany({
    where: { organizationId },
    select: { key: true, enabled: true, updatedById: true, updatedAt: true },
  });
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const ids = [...new Set(rows.map((r) => r.updatedById).filter((id): id is string => id !== null))];
  const users = ids.length
    ? await db.user.findMany({
        where: { id: { in: ids }, organizationId },
        select: { id: true, role: true },
      })
    : [];
  const roleById = new Map(users.map((u) => [u.id, u.role]));
  return Object.values(FEATURE_FLAG_CATALOG).map((def) => {
    const row = byKey.get(def.key);
    const effective = row && def.state === "available" ? row.enabled : def.defaultEnabled && def.state === "available";
    return {
      key: def.key,
      state: def.state,
      description: def.description,
      defaultEnabled: def.defaultEnabled,
      enabled: effective,
      overridden: row !== undefined,
      updatedById: row?.updatedById ?? null,
      updatedByRole: row?.updatedById ? (roleById.get(row.updatedById) ?? null) : null,
      updatedAt: row ? row.updatedAt.toISOString() : null,
    };
  });
}

/** Admin-only: the catalogue with each flag's effective value for this org. */
export async function listFeatureFlags(principal: Principal): Promise<{ flags: FlagView[] }> {
  requireAdmin(principal);
  return { flags: await views(principal.organizationId) };
}

/**
 * Admin-only: set a flag for the organisation. Unknown key 400, non-boolean
 * 400, enabling a "planned" flag 422. Audits `feature_flag.updated` with the
 * key and the new value only.
 */
export async function setFeatureFlag(
  principal: Principal,
  input: { key?: unknown; enabled?: unknown },
): Promise<{ flag: FlagView }> {
  requireAdmin(principal);
  const key = typeof input.key === "string" ? input.key : "";
  const def = FEATURE_FLAG_CATALOG[key];
  if (!def) throw new FeatureFlagError("unknown feature flag", 400);
  if (typeof input.enabled !== "boolean") throw new FeatureFlagError("enabled must be true or false", 400);
  if (def.state !== "available" && input.enabled === true) {
    throw new FeatureFlagError("flag is planned and cannot be enabled until the behaviour exists", 422);
  }

  await db.featureFlag.upsert({
    where: { organizationId_key: { organizationId: principal.organizationId, key } },
    create: {
      organizationId: principal.organizationId,
      key,
      enabled: input.enabled,
      updatedById: principal.userId ?? null,
    },
    update: {
      enabled: input.enabled,
      updatedById: principal.userId ?? null,
    },
  });
  await audit(
    "feature_flag.updated",
    { key, enabled: input.enabled },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  const flags = await views(principal.organizationId);
  return { flag: flags.find((f) => f.key === key)! };
}
