/**
 * Server-authoritative patient context for safety screening.
 *
 * Hazard H-09: the population gate existed, but /api/verify only saw the
 * browser's per-visit toggles. A registered child (or a patient with a stored
 * pregnancy/renal/hepatic context) could therefore be screened as an adult
 * simply because the client did not send the stored value back.
 *
 * This module merges the selected patient's stored contexts and age-derived
 * age band with any visit-specific declarations. It does not define new
 * boundaries: age maps only to the existing `age_under_*` gate codes, and the
 * boundary itself remains the unapproved engineering default (HRD-10).
 *
 * A stored age cannot be removed by the browser; request contexts are additive.
 * An absent age still produces no band here (the separate missing-information
 * policy remains a human decision, recorded in the clinical decision brief).
 */

/**
 * Map a known integer age to the narrowest existing paediatric gate code.
 * Returns null for adults, missing ages, and malformed values.
 */
export function agePopulationContext(
  ageYears: number | null | undefined,
): string | null {
  if (
    typeof ageYears !== "number" ||
    !Number.isInteger(ageYears) ||
    ageYears < 0 ||
    ageYears > 120
  ) {
    return null;
  }
  if (ageYears < 2) return "age_under_2";
  if (ageYears < 4) return "age_under_4";
  if (ageYears < 12) return "age_under_12";
  if (ageYears < 16) return "age_under_16";
  if (ageYears < 18) return "age_under_18";
  return null;
}

/** Parse the comma-separated `Patient.contexts` column without discarding
 *  unknown legacy codes (they may be gate codes added later). */
export function parseStoredPatientContexts(
  raw: string | null | undefined,
): string[] {
  if (!raw) return [];
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const code = part.trim();
    if (code && !out.includes(code)) out.push(code);
  }
  return out;
}

/**
 * Stored profile contexts + age-derived band + visit-specific declarations.
 * Order is stable (profile, age band, request) and duplicates collapse.
 */
export function mergeVerificationContexts(
  profileContexts: string | null | undefined,
  ageYears: number | null | undefined,
  declaredContexts: readonly unknown[] | null | undefined,
): string[] {
  const out: string[] = [];
  const add = (value: unknown) => {
    if (typeof value !== "string") return;
    const code = value.trim();
    if (code && !out.includes(code)) out.push(code);
  };

  for (const code of parseStoredPatientContexts(profileContexts)) add(code);
  add(agePopulationContext(ageYears));
  if (Array.isArray(declaredContexts)) {
    for (const code of declaredContexts.slice(0, 20)) add(code);
  }
  return out;
}
