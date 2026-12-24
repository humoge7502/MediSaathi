/**
 * Declared-context equivalence in the product tier.
 * Twin of apps/api/tests/test_context_aliases.py.
 *
 * The rule tables file one clinical condition under two codes and both engines
 * matched the declared context with an exact string test, so a patient who
 * declared one spelling was screened against roughly half the table. Measured
 * against data/contraindications.csv on 2026-12-24:
 *
 *   qt_prolongation_history  57 molecules
 *   long_qt_history          42 molecules
 *   overlap                  15
 *   union                    84
 *
 * The engine-level cases below are the molecules the split actually stranded,
 * not synthetic rows:
 *
 *   sotalol, erythromycin, haloperidol, chloroquine  -> only long_qt_history
 *   digoxin, carvedilol, dasatinib, doxorubicin      -> only qt_prolongation_history
 *
 * A patient on sotalol who declared "qt_prolongation_history" was not warned
 * about a QT-prolonging drug with a history of QT prolongation, and vice versa
 * for digoxin. Neither produced a finding, a warning, or a queue item — the
 * failure mode was silence, which no amount of result-counting catches.
 *
 * The asymmetric pair is pinned separately: `alcohol_use_disorder` implies
 * `alcohol` (metronidazole and tinidazole are `absolute` there, only `relative`
 * under `alcohol`), but the reverse does NOT hold. Treating the pair as an
 * equivalence would upgrade a moderate finding to severe for anyone who merely
 * reports drinking.
 *
 * `heart_failure` / `hf_refduced` are deliberately absent: reduced ejection
 * fraction is a subset, not a synonym, and bridging them would fire 70
 * heart-failure rules on a patient who declared only reduced EF.
 */
import {
  CONTEXT_CODES,
  CONTEXT_EQUIVALENTS,
  CONTEXT_IMPLIES,
  contextReaches,
} from "@/lib/safety/dataset";
import { runSafetyPlane } from "@/lib/safety/engine";
import { describe, expect, test } from "bun:test";

const QT_CODES = ["qt_prolongation_history", "long_qt_history"] as const;

/** Contraindication findings the plane reports for one line under one context. */
function contraFindings(line: string, contexts: string[]) {
  const report = runSafetyPlane({ rawLines: [line], contexts, lineConfidence: [0.97] });
  return report.findings.filter((f) => f.kind === "contraindication");
}

/** "molecule|condition" keys, so two runs compare as sets rather than order. */
function contraKeys(line: string, contexts: string[]): Set<string> {
  return new Set(contraFindings(line, contexts).map((f) => `${f.molecule}|${f.condition}`));
}

describe("context equivalence tables", () => {
  test("the QT and G6PD spellings are equivalent in both directions", () => {
    expect(contextReaches(["qt_prolongation_history"], "long_qt_history")).toBe(true);
    expect(contextReaches(["long_qt_history"], "qt_prolongation_history")).toBe(true);
    expect(contextReaches(["g6pd_deficiency"], "glucose_6_pd_deficiency")).toBe(true);
    expect(contextReaches(["glucose_6_pd_deficiency"], "g6pd_deficiency")).toBe(true);
  });

  test("alcohol use disorder implies alcohol, never the reverse", () => {
    // The clinical asymmetry: metronidazole and tinidazole are `absolute` under
    // the disorder and only `relative` under plain alcohol use.
    expect(contextReaches(["alcohol_use_disorder"], "alcohol")).toBe(true);
    expect(contextReaches(["alcohol"], "alcohol_use_disorder")).toBe(false);
  });

  test("reduced ejection fraction is a subset, not a synonym", () => {
    expect(contextReaches(["heart_failure"], "hf_refduced")).toBe(false);
    expect(contextReaches(["hf_refduced"], "heart_failure")).toBe(false);
  });

  test("an undeclared or empty context satisfies nothing", () => {
    expect(contextReaches([], "qt_prolongation_history")).toBe(false);
    expect(contextReaches(null, "qt_prolongation_history")).toBe(false);
    expect(contextReaches(undefined, "qt_prolongation_history")).toBe(false);
  });

  test("a code carrying no alias still matches itself", () => {
    // The tables are an addition to the match law, not a gate in front of it.
    expect(contextReaches(["pregnancy"], "pregnancy")).toBe(true);
    expect(contextReaches(["lactation"], "pregnancy")).toBe(false);
  });
});

describe("the plane screens the whole QT table from either spelling", () => {
  test("sotalol is caught by a patient who declared the other QT spelling", () => {
    // Sotalol is filed ONLY under long_qt_history. Before the alias law this
    // line produced no contraindication finding at all under the other code.
    const stranded = contraFindings("Tab Sotagard 40 OD x 30 days", ["qt_prolongation_history"]);
    expect(stranded.some((f) => f.kind === "contraindication" && f.molecule === "sotalol")).toBe(true);
    expect(
      stranded.some((f) => f.kind === "contraindication" && f.condition === "long_qt_history")
    ).toBe(true);

    // The control: the spelling sotalol is actually filed under still fires.
    const direct = contraFindings("Tab Sotagard 40 OD x 30 days", ["long_qt_history"]);
    expect(direct.length).toBe(stranded.length);
  });

  test("digoxin is caught by a patient who declared the other QT spelling", () => {
    // The mirror case: digoxin is filed ONLY under qt_prolongation_history.
    const stranded = contraFindings("Tab Digoxin 0.25 OD x 30 days", ["long_qt_history"]);
    expect(stranded.some((f) => f.kind === "contraindication" && f.molecule === "digoxin")).toBe(true);
    expect(
      stranded.some((f) => f.kind === "contraindication" && f.condition === "qt_prolongation_history")
    ).toBe(true);
  });

  test("a declaration with no matching rule still produces nothing", () => {
    // The control against a widening that turns every context into every rule:
    // sotalol carries no gout rule, so declaring gout must stay silent.
    expect(contraFindings("Tab Sotagard 40 OD x 30 days", ["gout"]).length).toBe(0);
  });

  test("both spellings agree on the full QT molecule set", () => {
    // Set-level: whichever spelling is declared, the same molecules are flagged.
    // A partial bridge shows up here as a set difference rather than a silently
    // missing row.
    for (const line of ["Tab Sotagard 40 OD x 30 days", "Tab Digoxin 0.25 OD x 30 days"]) {
      expect(contraKeys(line, [QT_CODES[0]])).toEqual(contraKeys(line, [QT_CODES[1]]));
    }
  });
});

describe("the tables are declared, not implied", () => {
  test("every aliased code is a context the product actually collects", () => {
    // An alias naming a code the UI never sends is dead law. Mirrors the same
    // assertion in apps/api/tests/test_context_aliases.py.
    const collectable = new Set(CONTEXT_CODES.map((c) => c.code));
    for (const [left, right] of [...CONTEXT_EQUIVALENTS, ...CONTEXT_IMPLIES]) {
      expect(collectable.has(left)).toBe(true);
      expect(collectable.has(right)).toBe(true);
      expect(left).not.toBe(right);
    }
  });
});
