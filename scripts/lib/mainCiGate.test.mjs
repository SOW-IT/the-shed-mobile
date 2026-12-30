import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { mainCiGate } from "./mainCiGate.mjs";

const push = { event: "push", ref: "refs/heads/main", releaseConfigured: "true" };

describe("mainCiGate", () => {
  test("a merge waiting for its number leaves the tests to its release commit", () => {
    expect(mainCiGate({ ...push, pending: "true" }).run).toBe(false);
  });

  test("a release commit, or a merge that set its own version, is tested", () => {
    expect(mainCiGate({ ...push, pending: "false" }).run).toBe(true);
  });

  test("with no release credential nothing follows the merge, so it is tested", () => {
    expect(mainCiGate({ ...push, pending: "true", releaseConfigured: "false" }).run).toBe(true);
    expect(mainCiGate({ ...push, pending: "true", releaseConfigured: undefined }).run).toBe(true);
  });

  test("anything unclear is tested", () => {
    expect(mainCiGate({ ...push, pending: "unknown" }).run).toBe(true);
    expect(mainCiGate({ ...push, pending: "" }).run).toBe(true);
    expect(mainCiGate({ ...push, pending: undefined }).run).toBe(true);
  });

  test("pull requests and merge groups are always tested", () => {
    expect(mainCiGate({ event: "pull_request", ref: "refs/pull/1/merge", pending: "true", releaseConfigured: "true" }).run).toBe(true);
    expect(mainCiGate({ event: "merge_group", ref: "refs/heads/gh-readonly-queue/main/pr-1", pending: "true", releaseConfigured: "true" }).run).toBe(true);
    expect(mainCiGate({ event: "push", ref: "refs/heads/other", pending: "true", releaseConfigured: "true" }).run).toBe(true);
  });

  test("every answer says why", () => {
    for (const pending of ["true", "false", "unknown"]) expect(mainCiGate({ ...push, pending }).reason).not.toBe("");
  });
});

// ci.yml's side of it. A job reads the gate through `needs`, so each job is
// checked for both halves: waiting for the gate, and the `if` that reads it.
const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
const jobsText = ci.slice(ci.indexOf("\njobs:\n"));
const jobs = Object.fromEntries(
  [...jobsText.matchAll(/^ {2}([a-z-]+):\n((?: {4}.*\n|[ \t]*\n| {2}#.*\n)*)/gm)].map(([, id, body]) => [id, body])
);
const TESTED = ["checks", "unit-tests", "backend-tests"];
const GATE = "needs.main-gate.outputs.run != 'false'";

describe("ci.yml and the main gate", () => {
  test("the gate runs on pushes only, so pull requests don't wait for it", () => {
    expect(jobs["main-gate"]).toMatch(/^ {4}if: github\.event_name == 'push'$/m);
    expect(jobs["main-gate"]).toMatch(/fetch-depth: 2/);
  });

  test("the plan, which starts the web jobs, waits for the gate and runs when it is skipped or fails", () => {
    expect(jobs.plan).toMatch(/^ {4}needs: main-gate$/m);
    expect(jobs.plan).toContain(`if: \${{ !cancelled() && ${GATE} }}`);
  });

  test("the two required checks are skipped, not failed, when the gate hands over", () => {
    expect(jobs.ci).toMatch(/^ {4}needs: \[main-gate, checks, unit-tests, backend-tests\]$/m);
    expect(jobs["web-sweep"]).toMatch(/^ {4}needs: \[main-gate, /m);
    for (const id of ["ci", ...TESTED]) expect(jobs[id], id).toContain(`\n    if: \${{ !(cancelled() && github.event_name != 'push') && ${GATE} }}\n`);
  });

  // A PR's next run waits for the replaced one's jobs to end, so only one of them goes on after a cancel. That one has
  // to: a skipped required check passes, so a run someone cancelled after its `ci` would let the PR merge.
  test("a replaced run stops at once, and a cancelled one still can't pass", () => {
    const goesOn = Object.keys(jobs).filter((id) => /^ {4}if: .*always\(\)/m.test(jobs[id]));
    expect(goesOn).toEqual(["web-sweep"]);
    // Nor can one where only `ci` was run again and then cancelled.
    expect(jobs["web-sweep"]).toMatch(/^ {4}needs: \[main-gate, ci, /m);
    expect(jobs["web-sweep"]).toContain("if: needs.ci.result == 'cancelled' || needs.ci.result == 'skipped'\n");
  });

  test("ci passes only when the checks and every test did, so a release that waits for ci waits for them all", () => {
    for (const id of TESTED) {
      expect(jobs[id]).toMatch(/^ {4}needs: \[main-gate\]$/m);
      expect(jobs[id]).not.toMatch(/^ {4}continue-on-error:/m);
    }
    const script = jobs.ci.slice(jobs.ci.indexOf("run: |\n") + "run: |\n".length);
    expect(jobs.ci).toContain("CHECKS: ${{ needs.checks.result }}\n");
    expect(jobs.ci).toContain("UNITS: ${{ needs.unit-tests.result }}\n");
    expect(jobs.ci).toContain("BACKEND: ${{ needs.backend-tests.result }}\n");
    const results = ["success", "failure", "cancelled", "skipped", ""];
    const passes = results.flatMap((CHECKS) => results.flatMap((UNITS) => results.map((BACKEND) => ({ CHECKS, UNITS, BACKEND })))).filter((env) => spawnSync("bash", ["-e", "-c", script], { env: { ...process.env, ...env } }).status === 0);
    expect(passes).toEqual([{ CHECKS: "success", UNITS: "success", BACKEND: "success" }]);
  });

  test("each check runs after a failed one, so one run reports them all", () => {
    for (const command of ["node scripts/ci-units.mjs lint", "npx expo install --check", "npx knip", "npx tsc --noEmit"]) {
      expect(jobs.checks).toContain(command);
    }
    // Lint, Expo versions, knip and typecheck start in the background, the
    // unit tests run, then their output is collected (scripts/ci-alongside.mjs,
    // which runs each command after a failed one).
    const steps = (id) => jobs[id].match(/if: \$\{\{ !cancelled\(\) && steps\.install\.outcome == 'success' \}\}/g);
    expect(steps("checks")).toHaveLength(3);
    expect(steps("unit-tests")).toHaveLength(1);
    expect(steps("backend-tests")).toHaveLength(2);
    // This one runs unless the plan says it can't matter: with no plan, it runs.
    expect(jobs["backend-tests"]).toContain("if: ${{ !cancelled() && steps.install.outcome == 'success' && steps.units.outputs.backend != 'false' }}\n        run: npx vitest run --coverage");
    const start = jobs.checks.indexOf("node scripts/ci-alongside.mjs start");
    const lint = jobs.checks.indexOf("run: node scripts/ci-units.mjs lint\n");
    const wait = jobs.checks.indexOf("node scripts/ci-alongside.mjs wait");
    expect(start).toBeGreaterThan(-1);
    expect(start < lint && lint < wait).toBe(true);
    expect(jobs["unit-tests"]).toContain("run: node scripts/ci-units.mjs test\n");
    const games = jobs["backend-tests"].indexOf("npx vitest run --tagsFilter=simulation $CHANGED $files\n");
    expect(games).toBeGreaterThan(jobs["backend-tests"].indexOf("npx vitest run --coverage"));
    // Tests outside what coverage measures run without it, in a step of their own, which leaves out only what the
    // coverage step runs (ciUnits.test.mjs). What they leave out by tag, the third runs: all of it off a PR.
    for (const id of TESTED) expect(jobs[id]).toContain("BASE: ${{ github.event_name == 'pull_request' && 'HEAD^1' || '' }}\n");
    expect(jobs["backend-tests"]).toContain("npx vitest run --coverage --tagsFilter='!simulation' --exclude 'src/**' --exclude 'scripts/**'\n");
    expect(jobs["backend-tests"]).toContain(`files="$(grep -rlE --include='*.test.*' '^// @module-tag${" "}simulation$|tags: \\["simulation"\\]' convex shared src scripts)"\n`);
    expect(jobs["backend-tests"]).toContain("CHANGED: ${{ github.event_name == 'pull_request' && '--changed=HEAD^1' || '' }}\n");
    for (const id of TESTED) expect(jobs[id]).toContain("fetch-depth: ${{ github.event_name == 'pull_request' && 2 || 1 }}\n");
    expect(TESTED.map((id) => (jobs[id].match(/npx vitest run/g) ?? []).length)).toEqual([0, 0, 2]);
    // Coverage thresholds are checked here, on the whole suite.
    expect(jobs["backend-tests"]).not.toContain("COVERAGE_THRESHOLDS");
  });

  // The other two steps skip a tagged test, so one the third step's search misses would run nowhere, and nothing would fail.
  test("the simulated games step finds every test that carries the tag", () => {
    const [, pattern, folders] = ci.match(/grep -rlE --include='\*\.test\.\*' '(.+)' ([a-z ]+)\)"/);
    const tagged = execFileSync("git", ["ls-files", "*.test.*"], { encoding: "utf8" })
      .split("\n")
      .filter((file) => file && file !== "scripts/lib/mainCiGate.test.mjs")
      .filter((file) => /@module-tag\s+simulation|\btags:[^\n]*simulation/.test(readFileSync(file, "utf8")));
    expect(tagged.length).toBeGreaterThan(10);
    const missed = tagged.filter((file) => !folders.split(" ").includes(file.split("/")[0]) || !new RegExp(pattern, "m").test(readFileSync(file, "utf8")));
    expect(missed).toEqual([]);
  });

  test("the sweep shards still run when the gate was skipped, unless a PR's verify screens stand in for them", () => {
    expect(jobs.sweep).toContain("if: ${{ !cancelled() && needs.plan.outputs.run == 'true' && needs.plan.outputs.covers-sweep != 'true' }}");
  });

  test("the Web sweep check reads verify's screen shards when they stood in for the sweep", () => {
    expect(jobs["web-sweep"]).toMatch(/^ {4}needs: \[main-gate, ci, plan, sweep, verify-shard\]$/m);
    expect(jobs["web-sweep"]).toContain("node scripts/verify-ci.mjs sweep --dir verify-shards");
  });

  // Releases wait for main's `ci` job, so nothing may make it wait for another commit's run.
  test("on main each commit's run has its own group, and no job queues behind another commit's", () => {
    expect(ci).toContain("\n    ${{ github.workflow }}-${{ github.ref }}${{ github.event_name == 'push' && format('-{0}', github.sha) || '' }}\n");
    for (const [id, body] of Object.entries(jobs)) expect(`${id}: ${/^ {4}concurrency:/m.test(body)}`).toBe(`${id}: false`);
  });

  // GitHub calls a job that ran out of time "cancelled", as it does one a newer commit replaced; a step's timeout is a failure.
  test.each([
    ["on main's schedule", "schedule", 45],
    ["on a pull request", "pull_request", 25],
  ])("a sweep shard that runs out of time %s fails by a step's limit, before the job's", (_, event, sweepMinutes) => {
    const minutes = (value) => {
      const [, scheduled, otherwise] = /^\$\{\{ github\.event_name == 'schedule' && (\d+) \|\| (\d+) \}\}$/.exec(value) ?? [null, value, value];
      return Number(event === "schedule" ? scheduled : otherwise);
    };
    const limits = [...jobs.sweep.matchAll(/^( +)timeout-minutes: (.+)$/gm)].map(([, indent, value]) => ({ step: indent.length > 4, minutes: minutes(value) }));
    expect(limits.filter((l) => !Number.isInteger(l.minutes))).toEqual([]);
    const steps = limits.filter((l) => l.step).reduce((sum, l) => sum + l.minutes, 0);
    expect(limits.find((l) => !l.step).minutes).toBeGreaterThan(steps);
    const sweeping = jobs.sweep.slice(jobs.sweep.indexOf("- name: Sweep screens\n"), jobs.sweep.indexOf("- name: Save Metro's cache"));
    expect(minutes(/^ {8}timeout-minutes: (.+)$/m.exec(sweeping)[1])).toBe(sweepMinutes);
  });

  test("a cancelled sweep fails the check, never skips it", () => {
    expect(jobs["web-sweep"]).toContain(`    if: \${{ always() && ${GATE} }}\n`);
  });

  test("main opens every screen on a timer, not after each merge", () => {
    expect(ci).toMatch(/^ {2}schedule:\n {4}- cron: "\d+ [\d,]+ \* \* \*"$/m);
    expect(jobs.plan).toContain("id: sweep\n        if: github.event_name != 'push'\n");
    expect(jobs.plan).toContain("else\n            node scripts/sweep-plan.mjs --full\n");
    expect(jobs["web-sweep"]).toContain(`if [ "$RUN" = "true" ]; then [ "$SWEEP" = "success" ]; else echo "Nothing to sweep."; fi\n`);
    expect(jobs.sweep).toContain("restore-keys: ${{ github.ref != 'refs/heads/main' && format('metro-web-{0}-', runner.os) || '' }}\n");
  });

  test("a failed sweep of main posts to Google Chat, and a pull request's never does", () => {
    const post = jobs["web-sweep"].slice(jobs["web-sweep"].indexOf("- name: Post main's failed sweep to Google Chat\n"));
    expect(post).toContain("        if: failure() && github.event_name == 'schedule'\n");
    expect(post).toContain("run: node scripts/chat-notify.mjs main-sweep\n");
  });

  test("no gated job is named like a required check", () => {
    expect(jobs["main-gate"]).toMatch(/^ {4}name: Main gate/m);
  });

  test("Chromium is installed through the retrying script", () => {
    expect(ci).not.toMatch(/playwright install/);
    expect(ci.match(/bash scripts\/ci-install-chromium\.sh/g)).toHaveLength(2);
  });
});
