import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { earlierDone, onceSummary, replayChains, retriesUnstarted, startsChain, HELD_STEP, heldForTests, testsVerdict, updateVerdict, upstreamVerdict, WAIT_STEP } from "./deployChain.mjs";
import { PUBLISH_STEP } from "./vercelRelease.mjs";

const workflow = (name) => readFileSync(new URL(`../../.github/workflows/${name}`, import.meta.url), "utf8");
const sha = (c) => c.repeat(40);
const [MERGE, RELEASE, MERGE2, RELEASE2, RELEASE12] = ["a", "b", "c", "d", "e"].map(sha);

describe("startsChain", () => {
  test("the release commit's run starts the chain; the merge's own run doesn't", () => {
    // 2.14.82: the merge's run finished after it pushed the release commit.
    expect(startsChain({ event: "push", conclusion: "success", upstreamSha: MERGE, mainSha: RELEASE })).toBe(false);
    expect(startsChain({ event: "push", conclusion: "success", upstreamSha: RELEASE, mainSha: RELEASE })).toBe(true);
  });

  test("a merge that stays main's tip (no release credential, or a manual bump) starts it", () => {
    expect(startsChain({ event: "push", conclusion: "success", upstreamSha: MERGE, mainSha: MERGE })).toBe(true);
  });

  test.each(["cancelled", "failure", "skipped"])("a %s Release version run starts nothing", (conclusion) => {
    expect(startsChain({ event: "push", conclusion, upstreamSha: RELEASE, mainSha: RELEASE })).toBe(false);
  });

  test("a Release version run by hand starts nothing; the push it makes does", () => {
    expect(startsChain({ event: "workflow_dispatch", conclusion: "success", upstreamSha: RELEASE, mainSha: RELEASE })).toBe(false);
  });
});

// Release version runs one at a time; a newer queued run replaces an older
// queued one. Each finished run is { upstreamSha, mainSha } with mainSha
// main's tip when it finished.
const chainsFor = (finished) => {
  const started = finished.filter((r) => startsChain({ event: "push", conclusion: r.conclusion ?? "success", ...r }));
  return started.map((r) => r.upstreamSha);
};

describe("one chain per merge, and the newest merge always gets one", () => {
  test("one merge", () => {
    expect(chainsFor([{ upstreamSha: MERGE, mainSha: RELEASE }, { upstreamSha: RELEASE, mainSha: RELEASE }])).toEqual([RELEASE]);
  });

  test("a second merge lands after the first is numbered: the first is overtaken, the second publishes once", () => {
    expect(
      chainsFor([
        { upstreamSha: MERGE, mainSha: RELEASE },
        // MERGE2 landed while RELEASE's run was running.
        { upstreamSha: RELEASE, mainSha: MERGE2 },
        { upstreamSha: MERGE2, mainSha: RELEASE2 },
        { upstreamSha: RELEASE2, mainSha: RELEASE2 },
      ])
    ).toEqual([RELEASE2]);
  });

  test("two merges a minute apart numbered together (the Snakes case): the shared release publishes once", () => {
    expect(
      chainsFor([
        // The first run numbered both merges in one release commit.
        { upstreamSha: MERGE, mainSha: RELEASE12 },
        { upstreamSha: MERGE2, mainSha: RELEASE12 },
        { upstreamSha: RELEASE12, mainSha: RELEASE12 },
      ])
    ).toEqual([RELEASE12]);
    // The second merge's queued run replaced by the release commit's.
    expect(
      chainsFor([
        { upstreamSha: MERGE, mainSha: RELEASE12 },
        { upstreamSha: MERGE2, mainSha: RELEASE12, conclusion: "cancelled" },
        { upstreamSha: RELEASE12, mainSha: RELEASE12 },
      ])
    ).toEqual([RELEASE12]);
  });
});

const run = (id, over = {}) => ({ id, head_sha: RELEASE, head_branch: "main", html_url: `https://github.com/o/r/actions/runs/${id}`, ...over });
const jobs = (step, conclusion) => [{ steps: [{ name: "Set up job", conclusion: "success" }, { name: step, conclusion }] }];
const STEP = "Publish to the production channel";

describe("earlierDone", () => {
  test("finds an earlier run that published this commit", () => {
    const found = earlierDone({ runs: [run(2), run(1)], jobsByRun: { 1: jobs(STEP, "success") }, sha: RELEASE, runId: 2, step: STEP });
    expect(found?.id).toBe(1);
  });

  test("a run that skipped, failed or was cancelled before publishing doesn't count", () => {
    for (const conclusion of ["skipped", "failure", "cancelled", null]) {
      expect(earlierDone({ runs: [run(1)], jobsByRun: { 1: jobs(STEP, conclusion) }, sha: RELEASE, runId: 2, step: STEP })).toBeNull();
    }
  });

  test("this attempt never counts, so re-running a failed publish publishes", () => {
    const attempt = (n, conclusion) => jobs(STEP, conclusion).map((job) => ({ ...job, run_attempt: n }));
    expect(earlierDone({ runs: [run(2)], jobsByRun: { 2: attempt(1, "success") }, sha: RELEASE, runId: "2", runAttempt: 1, step: STEP })).toBeNull();
    expect(earlierDone({ runs: [run(2)], jobsByRun: { 2: [...attempt(1, "failure"), ...attempt(2, "success")] }, sha: RELEASE, runId: "2", runAttempt: 2, step: STEP })).toBeNull();
  });

  test("an earlier attempt of this run that published counts, so re-running it publishes nothing", () => {
    const jobsByRun = { 2: [...jobs(STEP, "success").map((job) => ({ ...job, run_attempt: 1 })), ...jobs(STEP, null).map((job) => ({ ...job, run_attempt: 2 }))] };
    expect(earlierDone({ runs: [run(2)], jobsByRun, sha: RELEASE, runId: 2, runAttempt: "2", step: STEP })?.id).toBe(2);
  });

  test("another commit, another step, or a branch preview doesn't count", () => {
    const jobsByRun = { 1: jobs(STEP, "success") };
    expect(earlierDone({ runs: [run(1, { head_sha: MERGE })], jobsByRun, sha: RELEASE, runId: 2, step: STEP })).toBeNull();
    expect(earlierDone({ runs: [run(1)], jobsByRun, sha: RELEASE, runId: 2, step: "Deploy to Convex" })).toBeNull();
    expect(earlierDone({ runs: [run(1, { head_branch: "feat/x" })], jobsByRun, sha: RELEASE, runId: 2, step: STEP })).toBeNull();
  });

  test("the summary names the run that did it", () => {
    expect(onceSummary({ workflow: "eas-update.yml", sha: RELEASE, run: run(1) })).toContain(
      "eas-update.yml already did this for bbbbbbb in [run 1](https://github.com/o/r/actions/runs/1)"
    );
  });
});

describe("replayChains", () => {
  test("counts the old rule's chains (every pushed run, even a skipped one) and the new rule's", () => {
    const counts = replayChains([
      { event: "push", conclusion: "success", upstreamSha: MERGE, mainSha: RELEASE },
      { event: "push", conclusion: "success", upstreamSha: RELEASE, mainSha: RELEASE },
      { event: "push", conclusion: "cancelled", upstreamSha: MERGE2, mainSha: RELEASE },
      { event: "workflow_dispatch", conclusion: "success", upstreamSha: RELEASE, mainSha: RELEASE },
    ]);
    expect(counts.get(RELEASE)).toEqual({ before: 3, after: 1 });
  });
});

describe("testsVerdict", () => {
  const ciRun = (conclusion, extra = {}) => ({ head_sha: RELEASE, head_branch: "main", event: "push", status: conclusion ? "completed" : "in_progress", jobs: [{ name: "ci", conclusion }], ...extra });
  const verdict = (runs, mainSha = RELEASE) => testsVerdict({ runs, sha: RELEASE, mainSha });

  test("only a ci job that succeeded lets the release through", () => {
    expect(verdict([ciRun("success")])).toBe("passed");
    for (const conclusion of ["failure", "cancelled", "timed_out"]) expect(verdict([ciRun(conclusion)])).toBe("failed");
    // The web sweep is still going, or failed: it isn't what this waits for.
    expect(verdict([ciRun("success", { status: "in_progress" })])).toBe("passed");
    expect(verdict([ciRun("success", { conclusion: "failure" })])).toBe("passed");
  });

  test("waits while ci is queued, running or not there yet", () => {
    expect(verdict([])).toBe("waiting");
    expect(verdict([ciRun(null)])).toBe("waiting");
    expect(verdict([ciRun(null, { jobs: [] })])).toBe("waiting");
  });

  test("a run that ended without a ci job is no pass", () => {
    expect(verdict([ciRun("success", { jobs: [] })])).toBe("failed");
  });

  test("another commit's, a branch's or a handed-over run says nothing", () => {
    expect(verdict([ciRun("success", { head_sha: "other" })])).toBe("waiting");
    expect(verdict([ciRun("success", { head_branch: "feat/x" })])).toBe("waiting");
    expect(verdict([ciRun("success", { event: "pull_request" })])).toBe("waiting");
    expect(verdict([ciRun("skipped")])).toBe("waiting");
  });

  test("a commit main has moved past stands aside, whatever its tests said", () => {
    for (const conclusion of ["success", "failure", "cancelled"]) expect(verdict([ciRun(conclusion)], "newer")).toBe("superseded");
  });
});

describe("heldForTests", () => {
  const devRun = (steps) => [{ name: "deploy", steps: Object.entries(steps).map(([name, conclusion]) => ({ name, conclusion })) }];

  test("a dev deploy that stopped at its tests is held", () => {
    expect(heldForTests(devRun({ [WAIT_STEP]: "success", [HELD_STEP]: "failure", "Deploy to dev Convex": "skipped" }))).toBe(true);
    for (const conclusion of ["failure", "cancelled", "timed_out"]) expect(heldForTests(devRun({ [WAIT_STEP]: conclusion }))).toBe(true);
  });

  test("one that was tried, had no key or stood aside isn't", () => {
    for (const deploy of ["success", "failure", "skipped"]) expect(heldForTests(devRun({ [WAIT_STEP]: "success", [HELD_STEP]: "skipped", "Deploy to dev Convex": deploy }))).toBe(false);
    expect(heldForTests(devRun({ [WAIT_STEP]: "skipped", [HELD_STEP]: "skipped" }))).toBe(false);
    expect(heldForTests([])).toBe(false);
  });

  test("a dev run being rerun is waited for, whatever its steps say so far", () => {
    const [held, deployed] = [devRun({ [HELD_STEP]: "failure" }), devRun({ [WAIT_STEP]: "success", [HELD_STEP]: "skipped" })];
    for (const status of ["queued", "in_progress"]) for (const jobs of [held, deployed, devRun({ [WAIT_STEP]: null }), []]) expect(upstreamVerdict({ status }, jobs)).toBe("waiting");
    expect(upstreamVerdict({ status: "completed" }, held)).toBe("held");
    expect(upstreamVerdict({ status: "completed" }, deployed)).toBeNull();
  });
});

describe("updateVerdict", () => {
  const verdict = (conclusion, mainSha = RELEASE, over = {}) => updateVerdict({ runs: [run(1, over)], jobsByRun: { 1: jobs(STEP, conclusion) }, sha: RELEASE, mainSha, step: STEP });

  test("only a publish that succeeded lets the older builds have the commit", () => {
    expect(verdict("success")).toBe("published");
    for (const conclusion of ["failure", "cancelled", "skipped", null]) expect(verdict(conclusion)).toBe("waiting");
    expect(updateVerdict({ runs: [], jobsByRun: {}, sha: RELEASE, mainSha: RELEASE, step: STEP })).toBe("waiting");
  });

  test("another commit's publish, or a branch's, doesn't count", () => {
    expect(verdict("success", RELEASE, { head_sha: MERGE })).toBe("waiting");
    expect(verdict("success", RELEASE, { head_branch: "feat/x" })).toBe("waiting");
  });

  test("a commit main has moved past stands aside, published or not", () => {
    for (const conclusion of ["success", null]) expect(verdict(conclusion, RELEASE2)).toBe("superseded");
  });
});

describe("retriesUnstarted", () => {
  const job = (conclusion, over = {}) => ({ conclusion, runner_id: 7, steps: [{ name: "Set up job", conclusion }], ...over });
  const unstarted = job("cancelled", { runner_id: 0, steps: [] });
  const retries = (list, over = {}) => retriesUnstarted({ run: { conclusion: "failure", run_attempt: 1, head_sha: RELEASE, ...over }, jobs: list, mainSha: RELEASE });

  test("a run whose only trouble was a job with no runner goes again (30 Dec 2026, run 52708323499)", () => {
    expect(retries([job("success"), unstarted, job("skipped")])).toBe(true);
  });

  test("a check that ran and failed, or was stopped, is left alone", () => {
    expect(retries([job("success"), job("failure")])).toBe(false);
    expect(retries([job("failure"), unstarted])).toBe(false);
    expect(retries([job("cancelled")])).toBe(false);
  });

  test("once only, for main's tip only, and never a run someone cancelled", () => {
    expect(retries([unstarted], { run_attempt: 2 })).toBe(false);
    expect(retries([unstarted], { head_sha: MERGE })).toBe(false);
    expect(retries([unstarted], { conclusion: "cancelled" })).toBe(false);
  });
});

// The workflows must say what the functions above say.
describe("the deploy chain's workflows", () => {
  test.each(["convex-deploy-dev.yml", "eas-update-legacy.yml"])("%s starts only for main's tip", (name) => {
    expect(workflow(name)).toMatch(
      /github\.event\.workflow_run\.event == 'push' &&\n\s+github\.event\.workflow_run\.conclusion == 'success' &&\n\s+github\.event\.workflow_run\.head_sha == github\.sha\)\)? \}\}/
    );
    expect(workflow(name)).toMatch(/^ {2}workflow_run:\n {4}workflows: \["Release version"\]\n {4}types: \[completed\]\n {4}branches: \[main\]\n/m);
  });

  test("nothing follows a skipped run", () => {
    expect(workflow("eas-update.yml")).toMatch(/github\.event\.workflow_run\.conclusion != 'skipped'/);
    expect(workflow("deploy-web-dev.yml")).toMatch(/!contains\(fromJSON\('\["cancelled", "skipped"\]'\), github\.event\.workflow_run\.conclusion\)/);
  });

  test("a push deploys the shared dev room only from the Plains stack's top branch", () => {
    const text = workflow("plains-deploy.yml");
    expect(text).toMatch(/^ {2}push:\n {4}branches: \["feat\/plains-\*\*"\]\n/m);
    expect(text).toContain("if: github.event_name != 'push' || !startsWith(github.ref_name, 'feat/plains-') || github.ref_name == (vars.PLAINS_DEV_BRANCH || 'feat/plains-pr8')");
  });

  test("the production room never deploys a commit main has moved past", () => {
    const text = workflow("plains-deploy.yml");
    expect(text).toMatch(/^ {6}- name: Skip a commit main has moved past\n {8}id: current\n/m);
    expect(text).toMatch(/^ {8}id: deploy\n {8}if: steps\.current\.outputs\.deploy == 'true'\n/m);
    expect(text).toContain("steps.current.outputs.deploy == 'false' && 'superseded'");
    expect(workflow("eas-update.yml")).toMatch(/if \[ "\$PLAINS" = "superseded" \]; then\n.*\n\s+echo "publish=false" >> "\$GITHUB_OUTPUT"\n\s+exit 0/);
  });

  test("EAS Update publishes each commit once", () => {
    expect(workflow("eas-update.yml")).toContain(`node scripts/deploy-once.mjs eas-update.yml "Publish to the production channel"; [ $? -eq 10 ]; }`);
    expect(workflow("eas-update.yml")).toMatch(/^ {6}- name: Publish to the production channel$/m);
  });

  test("prod Convex, the room, the bundle and the publish wait for the commit's tests", () => {
    const text = workflow("eas-update.yml");
    expect(text).toMatch(/^ {2}tests:\n {4}needs: check\n/m);
    expect(text).toMatch(/run: node scripts\/deploy-wait-tests\.mjs\n/);
    expect(text).toMatch(/^ {2}convex:\n {4}needs: \[check, tests\]\n {4}if: needs\.tests\.outputs\.outcome == 'passed'\n/m);
    // The bundle too, so a held run's rerun exports afresh instead of finding its exports expired.
    expect(text).toMatch(/^ {2}bundle:\n {4}needs: \[check, tests\]\n {4}if: needs\.tests\.outputs\.outcome == 'passed'\n/m);
    // Only "passed" gets past the publish's own look, before it asks about Convex.
    expect(text).toMatch(/case "\$TESTS" in\n\s+passed\) ;;[^]*?\*\)\n[^]*?exit 1\n[^]*?esac\n\s+case "\$CONVEX" in/);
    // A run by hand waits too, unless the box is ticked.
    expect(text).toMatch(/skip_checks:\n\s+description: .*\n\s+type: boolean\n\s+default: false\n/);
    expect(text).toContain("SKIP_CHECKS: ${{ inputs.skip_checks }}");
    // The job the script looks for, in the workflow it looks in.
    expect(workflow("ci.yml")).toMatch(/^ {2}ci:\n {4}needs: \[main-gate, checks, unit-tests, backend-tests\]\n/m);
  });

  test("a merge's dev Convex and dev web deploys wait for its tests too, and fail when they don't pass", () => {
    const fails = /name: Fail when the tests didn't pass\n {8}if: \$\{\{ contains\(fromJSON\('\["failed", (?:"held", )?"unknown"\]'\), steps\.tests\.outputs\.outcome\) \}\}\n {8}run: exit 1\n/;
    const dev = workflow("convex-deploy-dev.yml");
    expect(dev).toMatch(fails);
    expect(dev.indexOf("run: node scripts/deploy-wait-tests.mjs")).toBeLessThan(dev.indexOf("npx convex deploy\n"));
    expect(dev).toContain("if: steps.current.outputs.deploy != 'false' && steps.tests.outputs.outcome != 'superseded'\n        id: key");
    const web = workflow("deploy-web-dev.yml");
    expect(web).toMatch(fails);
    expect(web).toContain("(github.event_name != 'workflow_run' || steps.tests.outputs.outcome == 'passed')");
    // The steps heldForTests looks for, and the run it looks in.
    for (const name of [WAIT_STEP, HELD_STEP]) expect(dev).toContain(`- name: ${name}\n`);
    for (const text of [web, workflow("eas-update.yml")]) {
      expect(text).toContain("UPSTREAM_RUN: ${{ github.event.workflow_run.id }}");
      expect(text).toContain('["failed", "held", "unknown"]');
    }
    // Reading ci's jobs needs this.
    for (const text of [dev, web]) expect(text).toMatch(/^permissions:\n {2}contents: read\n {2}actions: read\n/m);
  });

  test("EAS Update deploys prod Convex beside the bundle, and publishes only after the deploy", () => {
    const text = workflow("eas-update.yml");
    expect(text).toMatch(/^ {2}convex:\n {4}needs: \[check, tests\]\n.*\n {4}uses: \.\/\.github\/workflows\/convex-deploy\.yml\n/m);
    expect(text).toMatch(/^ {2}publish:\n {4}needs: \[check, tests, convex, bundle, plains\]\n/m);
    // The room deploys after prod Convex, so it can't earn what the old Convex can't save (CodeRabbit on #785).
    expect(text).toMatch(/^ {2}plains:\n {4}needs: \[check, convex\]\n.*\n {4}uses: \.\/\.github\/workflows\/plains-deploy\.yml\n {4}with:\n.*\n {6}environment: production\n/m);
    expect(text).toMatch(/if \[ "\$PLAINS" != "deployed" \]; then/);
    // Only "deployed" lets the publish through.
    expect(text).toMatch(/case "\$CONVEX" in\n\s+deployed\) ;;/);
    expect(text).toContain("--skip-bundler --input-dir update-production");
    // convex-deploy.yml is called, not chained, so nothing else starts a prod deploy.
    expect(workflow("convex-deploy.yml")).toMatch(/^ {2}workflow_call:\n/m);
    expect(workflow("convex-deploy.yml")).not.toMatch(/workflow_run/);
  });

  test("the website deploys once a release, after phones have it, and never from a push", () => {
    const web = workflow("deploy-web.yml");
    expect(web).toMatch(/^on:\n {2}workflow_run:\n {4}workflows: \["EAS Update"\]\n {4}types: \[completed\]\n {4}branches: \[main\]\n {2}workflow_dispatch:\n/m);
    expect(web).toContain("          UPSTREAM_RUN: ${{ github.event.workflow_run.id }}\n          VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}\n        run: node scripts/deploy-web-release.mjs\n");
    expect(workflow("eas-update.yml")).toMatch(/^name: EAS Update\n/);
    expect(workflow("eas-update.yml")).toContain(`- name: ${PUBLISH_STEP}\n`);
    expect(web).toMatch(/if: failure\(\)\n[^]*run: node scripts\/chat-notify\.mjs web-release\n/);
    expect(JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")).git).toEqual({ deploymentEnabled: false });
  });

  test("the older builds get an update only after main's own was published", () => {
    const text = workflow("eas-update-legacy.yml");
    expect(text).toMatch(/^ {2}released:\n.*\n {4}needs: \[plan, imports, smoke\]\n/m);
    expect(text).toMatch(/if: github\.event_name == 'workflow_run'\n {8}env:\n.*\n {10}GATE_RESULT: \$\{\{ steps\.gate\.outputs\.result \}\}\n {8}run: node scripts\/legacy-wait-update\.mjs\n/);
    expect(text).toMatch(/^ {2}publish:\n.*\n {4}needs: \[plan, released\]\n/m);
    expect(text).toContain("!cancelled() && needs.released.result == 'success' &&\n      (github.event_name != 'workflow_run' || contains(fromJSON('[\"published\", \"gate-failed\"]'), needs.released.outputs.outcome)) }}");
    expect(text).toContain("GATE_RESULT: ${{ needs.released.outputs.gate }}\n");
    expect(text.match(/eas-update-legacy\.mjs publish/g)).toHaveLength(1);
  });

  test("older builds are published for one release at a time, and a newer release's checks don't wait for an older one's", () => {
    const text = workflow("eas-update-legacy.yml");
    expect(text.match(/^ *concurrency:/gm)).toEqual(["    concurrency:"]);
    expect(text.indexOf("    concurrency:\n      group: eas-update-legacy-${{ github.event_name }}\n      cancel-in-progress: false\n")).toBeGreaterThan(text.indexOf("\n  publish:\n"));
  });
});
