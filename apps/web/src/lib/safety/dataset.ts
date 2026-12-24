/**
 * Vaidya — the safety tables, and what the product is allowed to ask about.
 *
 * The three rule tables and the graph-rule groups are GENERATED, not curated
 * here: they are the whole of data/brands.csv, data/interactions.csv and
 * data/contraindications.csv, compiled by tools/build_web_dataset.py into
 * ./tables.generated.ts with the API tier's own key rules (fold the brand cell,
 * keep combination granularity, copy severity verbatim). See that file's header
 * for the law and the numbers.
 *
 * What the curated extract cost: the product tier could name 86 molecules and
 * address 865 of 9 660 documented interaction rows, while the API tier decided
 * over 583 and 9 290. Parity never noticed, because the shared corpus only names
 * brands the small copy happened to hold — which is the definition of a test that
 * pins the wrong thing.
 *
 * What is still hand-maintained here, on purpose:
 *  - SNAPSHOT: the tag every verdict carries. It is the API tier's tag, because
 *    both tiers now read the same rows.
 *  - CONTEXT_CODES: the conditions the product collects from a patient. The
 *    codes are the contracts vocabulary (`medisaathi_contracts.CONTEXT_CODES`)
 *    and apps/api/tests/test_dose_caps.py fails if a contraindication row names
 *    a code outside it; the labels are UI text, so they stay here.
 *
 * Provenance of the rows themselves is in the CSVs' `source` column, carried
 * into the generated table and reported by /api/evidence — including the rows
 * whose mechanism was authored from the DDInter coverage pattern rather than
 * copied from a DDInter pair page (CC BY-NC-SA 4.0: non-commercial).
 */

export {
  BRANDS,
  CONTRAINDICATIONS,
  INTERACTIONS,
  MOLECULE_GROUPS,
  type BrandRow,
  type ContraindicationRow,
  type InteractionRow,
} from "./tables.generated";

export const SNAPSHOT = "2026-09";

export const CONTEXT_CODES: { code: string; label: string }[] = [
  { code: "pregnancy", label: "Pregnant" },
  { code: "lactation", label: "Breastfeeding" },
  { code: "age_under_2", label: "Child under 2" },
  { code: "age_under_4", label: "Child under 4" },
  { code: "age_under_12", label: "Child under 12" },
  { code: "age_under_16", label: "Child under 16" },
  { code: "age_under_18", label: "Child under 18" },
  { code: "age_over_65", label: "Adult over 65" },
  { code: "peptic_ulcer", label: "Peptic ulcer" },
  { code: "renal_severe", label: "Severe kidney disease" },
  { code: "renal_moderate", label: "Moderate kidney disease" },
  { code: "hepatic_severe", label: "Severe liver disease" },
  { code: "hepatic_moderate", label: "Moderate liver disease" },
  { code: "asthma_aspirin_sensitive", label: "Aspirin-sensitive asthma" },
  { code: "myasthenia_gravis", label: "Myasthenia gravis" },
  { code: "hyperkalemia", label: "High potassium" },
  { code: "hypokalemia", label: "Low potassium" },
  { code: "active_bleeding", label: "Active bleeding" },
  { code: "heart_failure", label: "Heart failure" },
  { code: "hf_refduced", label: "Heart failure (reduced EF)" },
  { code: "heart_block", label: "Heart block" },
  { code: "epilepsy", label: "Epilepsy" },
  { code: "gout", label: "Gout" },
  { code: "glaucoma", label: "Glaucoma" },
  { code: "bph", label: "Enlarged prostate (BPH)" },
  { code: "bradycardia", label: "Slow heartbeat" },
  { code: "diabetes", label: "Diabetes" },
  { code: "thyroid_disease", label: "Thyroid disease" },
  { code: "osteoporosis", label: "Osteoporosis" },
  { code: "porphyria", label: "Porphyria" },
  { code: "g6pd_deficiency", label: "G6PD deficiency" },
  { code: "glucose_6_pd_deficiency", label: "G6PD deficiency (alias)" },
  { code: "long_qt_history", label: "Long QT history" },
  { code: "qt_prolongation_history", label: "QT prolongation history" },
  { code: "alcohol", label: "Alcohol use" },
  { code: "alcohol_use_disorder", label: "Alcohol use disorder" },
  { code: "grapefruit", label: "Grapefruit interaction risk" },
  { code: "hypothyroid_uncontrolled", label: "Uncontrolled hypothyroidism" },
  { code: "hypoglycemia_unaware", label: "Hypoglycemia unawareness" },
  { code: "hypersensitivity", label: "Drug hypersensitivity" },
  { code: "diabetes_insipidus", label: "Diabetes insipidus" },
  { code: "pheochromocytoma", label: "Pheochromocytoma" },
  { code: "iodinated_contrast_48h", label: "Contrast scan within 48h" },
];

/**
 * Declared-context equivalence and implication law — the TS twin of
 * `CONTEXT_EQUIVALENTS` / `CONTEXT_IMPLIES` in
 * packages/contracts/medisaathi_contracts/__init__.py.
 *
 * The rule tables file one clinical state under two spellings, and matching by
 * exact string reached only the spelling the patient happened to declare.
 * Measured against data/contraindications.csv: `qt_prolongation_history` holds
 * 57 molecules and `long_qt_history` 42, with only 15 in common — so a patient
 * who declared one spelling was screened against roughly half the table.
 * Sotalol, erythromycin, haloperidol and chloroquine sit only under
 * long_qt_history; abiraterone, crizotinib, dasatinib and doxorubicin only
 * under qt_prolongation_history.
 *
 * IMPLICATION is one-directional and NOT symmetric. `alcohol_use_disorder`
 * carries higher-severity rules than `alcohol`: metronidazole and tinidazole
 * are `absolute` there and only `relative` under `alcohol`. Treating the pair
 * as equivalent would upgrade a moderate finding to severe for anyone who
 * simply reports drinking — a false positive in the place where a spurious
 * severe alert does the most damage. A person with alcohol use disorder does
 * drink alcohol, so the implication runs one way only.
 *
 * `heart_failure` and `hf_refduced` are deliberately absent: reduced ejection
 * fraction is a subset of heart failure, not another name for it. Collapsing
 * them would fire 70 heart-failure rules on a patient who declared only
 * reduced EF.
 *
 * Parity: tests/context-aliases.test.ts compares these tables against the
 * Python module's, so a divergence fails the build instead of splitting the
 * verdicts.
 */
export const CONTEXT_EQUIVALENTS: readonly (readonly [string, string])[] = [
  ["qt_prolongation_history", "long_qt_history"],
  ["g6pd_deficiency", "glucose_6_pd_deficiency"],
];

/** Declaring the key satisfies the value; the reverse does not hold. */
export const CONTEXT_IMPLIES: readonly (readonly [string, string])[] = [
  ["alcohol_use_disorder", "alcohol"],
];

/**
 * code -> every rule code a patient who declares `code` satisfies. Each entry
 * includes its own code, so a lookup never needs a special case for a code
 * that carries no alias.
 */
const CONTEXT_SATISFIES: Map<string, ReadonlySet<string>> = (() => {
  const table = new Map<string, Set<string>>();
  const add = (declared: string, satisfied: string): void => {
    const set = table.get(declared) ?? new Set([declared]);
    set.add(satisfied);
    table.set(declared, set);
  };
  for (const [left, right] of CONTEXT_EQUIVALENTS) {
    add(left, right);
    add(right, left);
  }
  for (const [declared, satisfied] of CONTEXT_IMPLIES) add(declared, satisfied);
  return table;
})();

/**
 * Whether the declared contexts satisfy a rule keyed on `code`.
 *
 * Replaces the bare `contexts.includes(code)` test at every match site, so the
 * equivalence law lives in one place instead of being re-derived per engine.
 * Mirror of `context_reaches` in the contracts package.
 */
export function contextReaches(
  contexts: readonly string[] | null | undefined,
  code: string
): boolean {
  for (const declared of contexts ?? []) {
    if (declared === code) return true;
    if (CONTEXT_SATISFIES.get(declared)?.has(code)) return true;
  }
  return false;
}
