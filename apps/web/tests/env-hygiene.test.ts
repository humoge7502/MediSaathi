/**
 * Environment-file hygiene (SEC-004), asserted rather than remembered.
 *
 * The finding: `apps/web/.env.development` was tracked, `.gitignore` named only
 * `.env` and `.env.local`, and the tracked file set `MEDISAATHI_ALLOW_DEMO_RESET=1`
 * — the one variable that unlocks `POST /api/seed {force:true}`, which archives
 * the active plan and rewrites the 14-day adherence timeline. Every clone
 * materialised an armed destructive route on a localhost dev server.
 *
 * Untracking the file fixes today's copy. This file is what keeps it fixed: the
 * finding is about the *index*, so a future `git add -f` or a new `.env.staging`
 * nobody thought to ignore fails here rather than shipping. It also pins what
 * the untracking must not break — the `.example` templates stay tracked (they
 * are documentation and every value in them is blank), the ignore rules cover
 * every variant Next.js loads, and no committed template ships an opt-in that
 * arms the destructive path. `tests/seed-gate.test.ts` owns the runtime half:
 * `forceAllowed` denies when neither variable is set.
 *
 * Deliberately not a source-text scan for the literal "ALLOW_DEMO_RESET=1": that
 * would pass on a file that sets it some other way, and would fail on this
 * file's own comment. The index is the thing the finding is about.
 */
import { describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const WEB_DIR = resolve(import.meta.dir, "..");
const REPO = resolve(WEB_DIR, "..", "..");

/** Every tracked path whose basename starts with `.env`. */
function trackedEnvFiles(): string[] {
  const out = execFileSync("git", ["ls-files", "-z"], { cwd: REPO, encoding: "utf8" });
  return out
    .split("\0")
    .filter((p) => p.length > 0)
    .filter((p) => (p.split("/").pop() ?? "").startsWith(".env"))
    .sort();
}

const EXAMPLE = /(^|\/)\.env\.example$/;

describe("only env templates are tracked (SEC-004)", () => {
  test("every tracked env file is a .example template", () => {
    const tracked = trackedEnvFiles();
    // The suite must not pass vacuously: if git ever reported nothing, the
    // assertion below would prove nothing. Both templates are known to exist.
    expect(tracked.length).toBeGreaterThanOrEqual(2);
    expect(tracked.filter((p) => !EXAMPLE.test(p))).toEqual([]);
  });

  test("the untracked destructive-reset opt-in stays untracked", () => {
    expect(trackedEnvFiles()).not.toContain("apps/web/.env.development");
  });

  test("the templates themselves are tracked", () => {
    const tracked = trackedEnvFiles();
    expect(tracked).toContain(".env.example");
    expect(tracked).toContain("apps/web/.env.example");
  });
});

describe("the ignore rules cover what Next.js loads", () => {
  /**
   * Asked of git itself, not re-implemented here. A hand-rolled matcher was the
   * first version of this test and it was wrong in exactly the way that matters:
   * a bare `.env` pattern in a `.gitignore` matches at ANY depth, while a naive
   * glob anchors it to the root — so the test failed on `apps/web/.env` while
   * git was ignoring it correctly.
   *
   * ONE git call for the whole matrix. `check-ignore` takes any number of paths
   * and prints the ignored ones; the per-path version spawned ~1 s of process
   * each on this host, so a 20-path loop ran past bun's per-test budget and
   * reddened the suite under load. `--no-index` so the answer is the rule's, not
   * the index's (a tracked file is never reported ignored, which would make the
   * assertion vacuous for the very file this finding is about).
   */
  function ignoredSubset(paths: string[]): Set<string> {
    // `spawnSync`, not `execFileSync`: `check-ignore` exits 1 to mean "none of
    // these paths are ignored", which is the CORRECT answer for the templates
    // asserted below. A helper that throws on non-zero cannot express that
    // answer, so it fails on the passing case. Exit 1 is a result; anything
    // above it is a real git failure and stays loud rather than being silently
    // read as "nothing is ignored".
    const proc = spawnSync("git", ["check-ignore", "--no-index", "-z", "--stdin"], {
      cwd: REPO,
      input: paths.join("\0") + "\0",
      encoding: "utf8",
    });
    if (proc.error) throw proc.error;
    if (proc.status !== 0 && proc.status !== 1) {
      throw new Error(`git check-ignore failed (exit ${proc.status}): ${proc.stderr}`);
    }
    return new Set((proc.stdout ?? "").split("\0").filter((p) => p.length > 0));
  }

  test("every env variant Next.js loads is ignored at every root", () => {
    const names = [".env", ".env.local", ".env.development", ".env.production", ".env.test", ".env.development.local"];
    const paths = names.flatMap((name) => ["", "apps/web/", "apps/api/"].map((root) => `${root}${name}`));
    const ignored = ignoredSubset(paths);
    // Report as a sorted list of the paths that are NOT ignored, so a failure
    // names the gap rather than just a count.
    expect(paths.filter((p) => !ignored.has(p))).toEqual([]);
  });

  test("the example templates are not ignored", () => {
    const ignored = ignoredSubset([".env.example", "apps/web/.env.example"]);
    expect([...ignored]).toEqual([]);
  });
});

describe("the shipped template arms nothing", () => {
  const example = readFileSync(join(WEB_DIR, ".env.example"), "utf8");

  test("MEDISAATHI_ALLOW_DEMO_RESET ships blank", () => {
    const m = example.match(/^MEDISAATHI_ALLOW_DEMO_RESET=(.*)$/m);
    expect(m).not.toBe(null);
    expect(m![1].trim()).toBe("");
  });

  test("MEDISAATHI_ADMIN_TOKEN ships blank", () => {
    const m = example.match(/^MEDISAATHI_ADMIN_TOKEN=(.*)$/m);
    expect(m).not.toBe(null);
    expect(m![1].trim()).toBe("");
  });

  test("no committed env template assigns a non-empty secret-looking value", () => {
    // The templates are the only env files tracked, so this is the whole shipped
    // surface. Blank and harmless defaults are allowed; a token, key or password
    // is not.
    for (const path of trackedEnvFiles()) {
      const text = readFileSync(join(REPO, path), "utf8");
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
        if (!m) continue;
        const [, key, value] = m;
        if (!/(TOKEN|SECRET|KEY|PASSWORD|CREDENTIAL)/.test(key)) continue;
        expect({ path, key, value: value.trim() }).toEqual({ path, key, value: "" });
      }
    }
  });
});
