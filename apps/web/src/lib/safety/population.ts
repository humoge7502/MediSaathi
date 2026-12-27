/**
 * Population gate — refuse a verdict outside the validated population.
 *
 * Hazard H-09. The Python tier has the same module at
 * apps/api/app/safety/population.py; this is its TypeScript twin and the two
 * MUST agree on the boundary, because the two planes screen the same
 * prescription and a patient refused on one tier but passed on the other is
 * exactly the divergence the parity corpus exists to prevent.
 *
 * WHAT THIS IS FOR
 * ----------------
 * docs/clinical/INTENDED_USE.md excludes paediatric, pregnancy, lactation and
 * renal/hepatic-impaired patients from the current build. Until this module
 * existed, NOTHING in the web tier enforced that exclusion: a child's
 * prescription was screened against adult daily maxima and could return a
 * confident `pass`. That is the worst possible output, because it does not read
 * as "we could not check this" - it reads as "safe".
 *
 * The gate runs BEFORE every finding rule. A contraindication or interaction
 * found for a patient outside the validated population is still a verdict the
 * rules cannot stand behind, because those rules were written for a different
 * population.
 *
 * WHY THE BOUNDARY IS DATA, NOT CONTROL FLOW
 * ------------------------------------------
 * Which characteristics trigger a refusal is a CLINICAL decision (HRD-10 in
 * docs/HUMAN_REQUIRED_DECISIONS.md) that has not been made. The default below
 * is therefore deliberately OVER-INCLUSIVE: it refuses on every context that
 * marks a patient outside the adult-typical population. A clinician can narrow
 * the list without touching verdict logic. Widening it must never be done for
 * convenience.
 *
 * Do not narrow this list to make a demo pass. tests/population-gate.test.ts
 * pins the default so a relaxation is a visible change to a test.
 */

/**
 * The population boundary the current rules were written for.
 *
 * Every code here is one the app actually collects (see CONTEXT_CODES in
 * ./dataset.ts). A context outside this set is NOT a population marker:
 * `age_over_65` lowers specific ceilings but is inside the adult population, so
 * refusing on it would block a routine geriatric prescription.
 *
 * PENDING CLINICAL REVIEW (HRD-10). This list is the engineering default, not
 * an approved boundary. It mirrors POPULATION_GATE_CODES in
 * apps/api/app/safety/population.py and the two must be kept in step.
 */
export const POPULATION_GATE_CODES: ReadonlySet<string> = new Set([
  // Paediatric. All bands refuse: the engine has no weight input, so it cannot
  // compute a paediatric dose even in principle.
  "age_under_2",
  "age_under_4",
  "age_under_12",
  "age_under_16",
  "age_under_18",
  // Pregnancy and lactation: excluded by intended use.
  "pregnancy",
  "lactation",
  // Renal and hepatic impairment: the ceiling table carries a handful of
  // renal-adjusted rows, but coverage is not sufficient to claim these patients
  // are screened. Refuse rather than partially screen.
  "renal_severe",
  "renal_moderate",
  "hepatic_severe",
  "hepatic_moderate",
]);

/** Human-readable reason per code. Kept separate from the code set so wording
 * can be revised (HRD-10 approves the wording) without changing which patients
 * are gated. Mirrors _REASON in the Python module. */
const REASON: Record<string, string> = {
  age_under_2: "a child under 2",
  age_under_4: "a child under 4",
  age_under_12: "a child under 12",
  age_under_16: "a patient under 16",
  age_under_18: "a patient under 18",
  pregnancy: "pregnancy",
  lactation: "lactation",
  renal_severe: "severe renal impairment",
  renal_moderate: "moderate renal impairment",
  hepatic_severe: "severe hepatic impairment",
  hepatic_moderate: "moderate hepatic impairment",
};

/** Reason token recorded on the verdict and in the audit event. Stable string:
 * dashboards and tests key on it. Mirrors REASON_TOKEN in the Python module. */
export const POPULATION_REASON_TOKEN = "outside_validated_population";

/**
 * The declared contexts that put this patient outside the population.
 *
 * Returns a sorted list, so the same input always produces the same message.
 * An empty list means the patient is inside the population *as far as the
 * declared context tells us* — absence of a context is not evidence the patient
 * is an adult, which is a separate hazard and is not solved here.
 */
export function gatingContexts(contexts: readonly string[] | null | undefined): string[] {
  if (!contexts) return [];
  const hit = new Set<string>();
  for (const c of contexts) {
    if (POPULATION_GATE_CODES.has(c)) hit.add(c);
  }
  return [...hit].sort();
}

/**
 * The sentence shown when the gate fires.
 *
 * Deliberately states three things: which characteristic triggered it, that the
 * product did not evaluate safety, and what to do instead. It NEVER says the
 * prescription is unsafe — that would be a clinical claim the gate cannot make.
 * Mirrors refusal_detail() in the Python module.
 */
export function refusalDetail(codes: readonly string[]): string {
  const named = codes.map((c) => REASON[c] ?? c.replace(/_/g, " "));
  const who =
    named.length === 1
      ? named[0]
      : named.slice(0, -1).join(", ") + " and " + named[named.length - 1];
  return (
    `Not evaluated: this prescription is for ${who}, which is outside the ` +
    `population this build is validated for. No interaction, contraindication ` +
    `or dose assessment has been made, so this is not a statement that the ` +
    `prescription is safe. A qualified pharmacist or physician must review it.`
  );
}
