/**
 * Role vocabulary — client-safe.
 *
 * Extracted from session.ts so the Team panel (a client component) can offer
 * the same list without importing next/headers-bound server code. session.ts
 * re-exports these names, so existing imports keep working and there is still
 * exactly one authority for the list.
 */
export const ROLES = ["owner", "admin", "clinician", "reviewer", "caregiver", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
