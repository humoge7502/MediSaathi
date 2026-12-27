/**
 * Population gate tests — web tier (hazard H-09).
 *
 * The TypeScript twin of apps/api/tests/test_population_gate.py. The boundary
 * constants live in src/lib/safety/population.ts and the gate fires at the top
 * of runSafetyPlane() in engine.ts.
 *
 * WHY THESE EXIST
 * ---------------
 * docs/clinical/CLINICAL_RISK_MANAGEMENT.md calls H-09 "the weakest control in
 * the risk file": intended use excludes paediatric, pregnancy, lactation and
 * renal/hepatic patients, and until this gate nothing in the web tier enforced
 * it. A child's prescription was screened against adult daily maxima and could
 * return a confident `pass`, which reads to a clinician as "safe".
 *
 * Written so the gate cannot be quietly weakened:
 *   - the boundary is asserted both ways (gated refuses, non-gated does not);
 *   - the refusal is a refusal, not a warning banner on a finding;
 *   - the wording makes no unsafe claim of its own;
 *   - the boundary covers every population marker the app collects, so growing
 *     CONTEXT_CODES fails a test instead of silently leaving a population ungated;
 *   - the Python and TypeScript boundaries are asserted equal, because the two
 *     planes screen the same prescription and must agree.
 *
 * The boundary itself (HRD-10) is a clinical decision not yet made. These tests
 * pin the engineering default, deliberately over-inclusive, so narrowing it is
 * a visible act.
 */
import { describe, expect, test } from "bun:test";
import { CONTEXT_CODES } from "@/lib/safety/dataset";
import { runSafetyPlane, type EngineInput } from "@/lib/safety/engine";
import {
  POPULATION_GATE_CODES,
  POPULATION_REASON_TOKEN,
  gatingContexts,
  refusalDetail,
} from "@/lib/safety/population";

function plane(lines: string[], contexts: string[] = []) {
  return runSafetyPlane({ rawLines: lines, contexts, skipGate: true });
}

const CLEAN = ["Telma 40 mg OD 30 days", "Glycomet 500 mg BD 30 days"];
const CHILD_DOXY = { lines: ["Doxy-1 100 mg BD 5 days"], context: "age_under_12" };

// ------------------------------------------------------------------ boundary

describe("population gate — the boundary", () => {
  test("every paediatric band is gated", () => {
    for (const code of [
      "age_under_2", "age_under_4", "age_under_12", "age_under_16", "age_under_18",
    ]) {
      expect(gatingContexts([code])).toEqual([code]);
    }
  });

  test("pregnancy and lactation are gated", () => {
    expect(gatingContexts(["pregnancy"])).toEqual(["pregnancy"]);
    expect(gatingContexts(["lactation"])).toEqual(["lactation"]);
  });

  test("renal and hepatic impairment are gated", () => {
    for (const code of [
      "renal_severe", "renal_moderate", "hepatic_severe", "hepatic_moderate",
    ]) {
      expect(gatingContexts([code])).toEqual([code]);
    }
  });

  test("the boundary covers every population marker the app collects", () => {
    const markers = CONTEXT_CODES.map((c) => c.code).filter(
      (c) =>
        c.startsWith("age_under") ||
        c.startsWith("renal_") ||
        c.startsWith("hepatic_") ||
        c === "pregnancy" ||
        c === "lactation"
    );
    for (const m of markers) {
      expect(POPULATION_GATE_CODES.has(m), `${m} is collected but not gated`).toBe(true);
    }
  });

  test("in-population contexts do not refuse", () => {
    // age_over_65 is the important case: it lowers citalopram to 20 mg and is a
    // routine prescription. Refusing it would block ordinary geriatric care and
    // teach users to ignore the refusal.
    for (const code of [
      "age_over_65", "peptic_ulcer", "heart_failure", "epilepsy",
      "asthma_aspirin_sensitive", "active_bleeding", "alcohol",
    ]) {
      expect(gatingContexts([code])).toEqual([]);
    }
  });

  test("no context, empty context, and a cleared declaration do not refuse", () => {
    expect(gatingContexts([])).toEqual([]);
    expect(gatingContexts(null)).toEqual([]);
    expect(gatingContexts(undefined)).toEqual([]);
  });

  test("multiple markers are reported together, in stable order", () => {
    const a = gatingContexts(["age_under_12", "renal_severe"]);
    const b = gatingContexts(["renal_severe", "age_under_12"]);
    expect(a).toEqual(["age_under_12", "renal_severe"]);
    expect(a).toEqual(b);
  });

  test("duplicate declarations collapse to one", () => {
    expect(gatingContexts(["age_under_12", "age_under_12"])).toEqual(["age_under_12"]);
  });
});

// ------------------------------------------------------------------- wording

describe("population gate — wording", () => {
  test("never claims the prescription is safe", () => {
    const d = refusalDetail(["age_under_12"]).toLowerCase();
    expect(d).toContain("not a statement that the prescription is safe");
    expect(d).toContain("not evaluated");
  });

  test("never claims the prescription is unsafe", () => {
    const d = refusalDetail(["age_under_12"]).toLowerCase();
    expect(d).not.toContain("dangerous");
    expect(d.replace("not a statement that the prescription is safe", "")).not.toContain("unsafe");
  });

  test("names the trigger and the action", () => {
    const d = refusalDetail(["age_under_12"]);
    expect(d).toContain("child under 12");
    expect(d).toContain("pharmacist or physician");
  });

  test("reads correctly for two markers", () => {
    const d = refusalDetail(["age_under_12", "renal_severe"]);
    expect(d).toContain(" and ");
    expect(d).toContain("child under 12");
    expect(d).toContain("severe renal impairment");
  });

  test("uses a stable reason token", () => {
    expect(POPULATION_REASON_TOKEN).toBe("outside_validated_population");
  });
});

// ----------------------------------------------------- behaviour in the plane

describe("population gate — behaviour in the safety plane", () => {
  test.each(["age_under_12", "pregnancy", "renal_severe", "hepatic_moderate"])(
    "an excluded patient is refused (%s)",
    (ctx) => {
      const report = plane(CLEAN, [ctx]);
      expect(report.verdict).toBe("refused");
      expect(report.headline).toContain("Not evaluated");
      expect(report.findings.length).toBe(0);
    }
  );

  test("a child's doxycycline prescription is refused, not contraindicated", () => {
    // Before the gate this returned "contraindication" from the dental-staining
    // rule. The gate answers first: a child is outside the validated population.
    const report = plane(CHILD_DOXY.lines, [CHILD_DOXY.context]);
    expect(report.verdict).toBe("refused");
    expect(report.findings.length).toBe(0);
  });

  test("the gate runs before findings — a real interaction is not published", () => {
    // Warfarin + aspirin is a genuine severe interaction. Declared as a child,
    // the build must not publish it: the rules are for another population.
    const report = plane(["Warf 5 mg OD 30 days", "Ecosprin 75 mg OD 30 days"], ["age_under_12"]);
    expect(report.verdict).toBe("refused");
    expect(report.findings.length).toBe(0);
  });

  test("a clean adult prescription still passes (the control)", () => {
    // Without this, a gate that refused everything would satisfy every test above.
    const report = plane(CLEAN);
    expect(report.verdict).toBe("pass");
  });

  test("an in-population declared condition still screens normally", () => {
    // age_over_65 must still reach the rules — it lowers citalopram's ceiling.
    const report = plane(["Tab Citalopram 20 20 mg TID x 14 days"], ["age_over_65"]);
    expect(report.verdict).toBe("confirm_queue");
    // The ceiling breach surfaces as a dose hazard (the plane's dose-cap path),
    // which is what the gate must not suppress for an in-population patient.
    expect(report.doseHazards.length).toBeGreaterThan(0);
  });

  test("a refusal carries no dose hazards", () => {
    const report = plane(["Tab Dolo 650 650 mg QID x 3 days"], ["hepatic_severe"]);
    expect(report.verdict).toBe("refused");
    expect(report.doseHazards.length).toBe(0);
  });
});

// -------------------------------------------------- cross-tier boundary parity

describe("population gate — cross-tier parity", () => {
  test("the TS boundary equals the Python boundary", async () => {
    // The two planes screen the same prescription; a patient refused on one
    // tier and passed on the other is the divergence the parity corpus exists
    // to prevent. Read the Python source and compare the code set.
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const py = readFileSync(
      join(import.meta.dir, "../../api/app/safety/population.py"),
      "utf8"
    );
    const m = py.match(/POPULATION_GATE_CODES[^=]*=\s*frozenset\(\{([\s\S]*?)\}\)/);
    expect(m, "POPULATION_GATE_CODES not found in the Python module").not.toBeNull();
    const pyCodes = [...m![1].matchAll(/"([a-z0-9_]+)"/g)].map((x) => x[1]).sort();
    expect([...POPULATION_GATE_CODES].sort()).toEqual(pyCodes);
  });
});
