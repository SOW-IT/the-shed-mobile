import { describe, expect, test } from "vitest";
import { attemptsOf, daysSince, failureOf, FIX_JOB_BRANCHES, flakeTable, isDay, jobKind, minutesBetween, oncePerRun, renderCiReport, spread } from "./ciRetro.mjs";
import { describeChecks } from "./verifyChecks.mjs";

const stamp = (line) => `2026-12-11T08:13:29.2735088Z ${line}`;

describe("jobKind", () => {
  test("folds a shard's contents out of its name", () => {
    expect(jobKind("Verify shard (screens 3 of 9)")).toBe("Verify web: screens");
    expect(jobKind("Verify shard (checks: hop, chase)")).toBe("Verify web: checks");
    expect(jobKind("Verify shard (checks ×3: plains-flyers)")).toBe("Verify web: changed checks, three times");
    expect(jobKind("Sweep screens (shard 2 of 6)")).toBe("Web sweep: screens");
    expect(jobKind("ci")).toBe("ci");
  });
});

test("isDay takes only a day that exists", () => {
  expect(["2026-12-30", "2026-13-01", "2026-02-30", "30 Dec 2026", ""].filter(isDay)).toEqual(["2026-12-30"]);
});

test("daysSince lists every day up to now, each asked for alone as GitHub lists 1,000 runs at most", () => {
  expect(daysSince("2026-12-30", Date.parse("2027-01-01T00:30:00Z"))).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
});

describe("oncePerRun", () => {
  const job = (run, attempt, name, started, id) => ({ run, attempt, name, started, id });

  test("drops the jobs a rerun's list carries over, and keeps the ones it ran again", () => {
    const jobs = [
      job(1, 2, "ci", "2026-12-10T23:45:37Z", 21),
      job(1, 2, "Verify shard (checks: hop)", "2026-12-11T00:04:00Z", 22),
      job(1, 1, "ci", "2026-12-10T23:45:37Z", 11),
      job(1, 1, "Verify shard (checks: hop)", "2026-12-10T23:46:00Z", 12),
      job(2, 1, "ci", "2026-12-10T23:45:37Z", 31),
    ];
    expect(oncePerRun(jobs).map((kept) => kept.id)).toEqual([11, 12, 31, 22]);
  });

  test("a skipped job, with no start, is kept once", () => {
    expect(oncePerRun([job(1, 1, "Sweep screens (shard 1 of 6)", null, 1), job(1, 2, "Sweep screens (shard 1 of 6)", null, 2)]).map((kept) => kept.id)).toEqual([1]);
  });
});

describe("spread", () => {
  test("gives the median, nine in ten, the most and the sum, leaving out what isn't a number", () => {
    expect(spread([4, 1, null, 3, 2, undefined, Number.NaN])).toEqual({ count: 4, median: 3, p90: 4, max: 4, sum: 10 });
    expect(spread([])).toEqual({ count: 0, median: 0, p90: 0, max: 0, sum: 0 });
  });
});

describe("failureOf", () => {
  // The line verify itself prints for these results, so a change to its wording fails here.
  const verdictLine = (results) => stamp(`[verify] ✘ after: web: route screens not opened (--skip routes); ${describeChecks(results).split("\n").join(" ")}`);
  const ran = (name, ...oks) => ({ name, platform: "web", runs: oks.map((ok) => ({ ok, seconds: 40, why: ok ? null : `✘ ${name} broke` })), verdict: oks.every(Boolean) ? "pass" : oks.some(Boolean) ? "flaky" : "fail", quarantine: null, slowestSeconds: 40, nearLimit: false });

  test("a check run once is named from the summary table, with why it failed", () => {
    const log = [
      verdictLine([ran("devotional-invite", true), ran("doubles", false)]),
      stamp("| doubles | web | after | fail | ✘ | 43s |"),
      stamp("| devotional-invite | web | after | pass | ✔ | 12s |"),
    ].join("\n");
    expect(failureOf(log)).toEqual({ cause: "checks", checks: [{ name: "doubles", passed: null, of: null, why: "doubles broke" }] });
  });

  test("a check run three times says how many passed, and a passing check beside it isn't named", () => {
    const log = verdictLine([ran("plains-party", true, true, true), ran("plains-flyers", true, false, true), ran("plains-ruins", false, false, false)]);
    const { cause, checks } = failureOf(log);
    expect(cause).toBe("checks");
    expect(checks).toEqual([
      { name: "plains-flyers", passed: 2, of: 3, why: "plains-flyers broke" },
      { name: "plains-ruins", passed: 0, of: 3, why: "plains-ruins broke" },
    ]);
  });

  test("the table's marks say how many of three runs passed, when the verdict line was cut before its tally", () => {
    const log = [stamp("[verify] ✘ after: web: route screens not opened (--skip routes); checks passed: a, b, c"), stamp("| plains-flyers | web | after | flaky | ✔✘✔ | 106s |"), stamp("| hop | web | after | pass | ✔✔✔ | 9s |")].join("\n");
    expect(failureOf(log).checks).toEqual([{ name: "plains-flyers", passed: 2, of: 3, why: "" }]);
  });

  test("a quarantined check beside a real failure isn't a failure, and its verdict isn't a check's name", () => {
    const quarantined = { ...ran("coins-rewin", true, false, false), quarantine: { check: "coins-rewin", platform: "web", owner: "deterministic-inputs (#648)", reason: "r", since: "2026-11-30" } };
    const log = [verdictLine([ran("plains-ruins", false, false, false), quarantined]), stamp("| coins-rewin | web | after | flaky, quarantined (deterministic-inputs (#648)) | ✔✘✘ | 54s |")].join("\n");
    expect(log).toContain("coins-rewin flaky (1 of 3 runs passed), owner");
    expect(failureOf(log).checks.map(({ name, passed, of }) => ({ name, passed, of }))).toEqual([{ name: "plains-ruins", passed: 0, of: 3 }]);
  });

  test("a log that couldn't be fetched is its own cause", () => {
    expect(failureOf(null)).toEqual({ cause: "log not read", checks: [] });
  });

  test("reads through the colour codes GitHub's logs carry", () => {
    const log = `2026-12-11T08:13:29.2Z \x1b[31m| hop | web | after | fail | ✘ | 9s |\x1b[0m`;
    expect(failureOf(log).checks.map((check) => check.name)).toEqual(["hop"]);
  });

  test("a job that never got a browser, a broken screen and anything else are told apart", () => {
    expect(failureOf(stamp("##[error]Playwright's Chromium could not be installed after 3 attempts.")).cause).toBe("chromium");
    expect(failureOf(stamp("[verify] ✘ after: web: 75 screens, 1 broken, 1 tap target(s) under 44×44")).cause).toBe("screens");
    expect(failureOf(stamp("##[error]The operation was canceled.")).cause).toBe("other");
    expect(failureOf("")).toEqual({ cause: "other", checks: [] });
  });
});

describe("flakeTable", () => {
  const failure = (branch, day, rerunPassed, ...checks) => ({ branch, day, rerunPassed, checks: checks.map(([name, passed = null, why = ""]) => ({ name, passed, why })) });
  const table = flakeTable([
    failure("feat/a", "2026-12-09", true, ["plains-party", null, "timed out"]),
    failure("feat/b", "2026-12-10", false, ["plains-party", null, "timed out"], ["plains-ruins", 0]),
    failure("feat/c", "2026-12-10", false, ["plains-party", 2, "no monster"]),
    failure("feat/c", "2026-12-11", false, ["plains-ruins", 0]),
  ]);

  test("counts a failure as both verdicts only when the same commit also passed the check", () => {
    expect(table.find((row) => row.name === "plains-party")).toEqual({ name: "plains-party", failed: 3, bothVerdicts: 2, branches: 3, days: ["2026-12-09", "2026-12-10"], why: "timed out" });
    // Failed every time it ran, twice: a broken check or a broken feature, not a flake.
    expect(table.find((row) => row.name === "plains-ruins")).toMatchObject({ failed: 2, bothVerdicts: 0, branches: 2 });
  });

  test("puts the checks with both verdicts first", () => {
    expect(table.map((row) => row.name)).toEqual(["plains-party", "plains-ruins"]);
  });
});

describe("attemptsOf", () => {
  const job = (attempt, name, conclusion, started, completed, created = "2026-12-10T00:00:00Z") => ({ attempt, name, conclusion, created, started, completed });
  const tries = attemptsOf({ id: 1, event: "pull_request", branch: "feat/a", sha: "abc", attempts: 2 }, [
    job(1, "ci", "success", "2026-12-10T00:01:00Z", "2026-12-10T00:09:00Z"),
    job(1, "Verify shard (checks: hop)", "failure", "2026-12-10T00:06:00Z", "2026-12-10T00:20:00Z"),
    job(1, "Sweep screens (shard 1 of 6)", "skipped", null, null),
    job(2, "Verify shard (checks: hop)", "success", "2026-12-10T00:30:00Z", "2026-12-10T00:42:00Z", "2026-12-10T00:29:00Z"),
  ]);

  test("gives each attempt its verdict, its minutes, its slowest job and its longest wait for a runner", () => {
    expect(tries).toEqual([
      { attempt: 1, verdict: "failure", runnerMinutes: 22, ended: "2026-12-10T00:20:00Z", longestWait: 6, slowest: { kind: "Verify web: checks", minutes: 14 } },
      { attempt: 2, verdict: "success", runnerMinutes: 12, ended: "2026-12-10T00:42:00Z", longestWait: 1, slowest: { kind: "Verify web: checks", minutes: 12 } },
    ]);
  });

  test("a cancelled job makes the attempt cancelled, and an attempt with no jobs isn't a pass", () => {
    expect(attemptsOf({ attempts: 1 }, [job(1, "ci", "cancelled", "2026-12-10T00:01:00Z", "2026-12-10T00:02:00Z"), job(1, "plan", "failure", "2026-12-10T00:01:00Z", "2026-12-10T00:02:00Z")])[0].verdict).toBe("cancelled");
    expect(attemptsOf({ attempts: 1 }, [])[0]).toMatchObject({ verdict: "unfinished", runnerMinutes: 0, slowest: null });
  });
});

describe("renderCiReport", () => {
  const attempt = (verdict, ended, minutes = 10) => ({ attempt: 1, verdict, runnerMinutes: minutes, ended, longestWait: 2, slowest: { kind: "Verify web: checks", minutes } });
  const prRun = (id, branch, tries, mergeOfMain = false) => ({ id, event: "pull_request", branch, sha: `sha${id}`, attempts: tries.length, mergeOfMain, tries });
  const report = renderCiReport({
    since: "2026-12-08",
    runs: [
      prRun(1, "feat/a", [attempt("failure", "2026-12-10T00:20:00Z"), attempt("success", "2026-12-10T00:40:00Z")]),
      prRun(2, "feat/b", [attempt("success", "2026-12-10T01:00:00Z", 16)], true),
      prRun(3, "feat/c", [attempt("cancelled", "2026-12-10T01:00:00Z")]),
      { id: 4, event: "push", branch: "main", sha: "sha4", attempts: 1, mergeOfMain: false, tries: [attempt("success", "2026-12-10T02:00:00Z")] },
    ],
    minutes: {
      a: { event: "pull_request", kind: "Verify web: checks", jobs: 4, minutes: 46 },
      b: { event: "push", kind: "Web sweep: screens", jobs: 1, minutes: 10 },
    },
    failures: [
      ...["feat/a", "feat/b", "feat/c"].map((branch) => ({ cause: "checks", branch, day: "2026-12-10", rerunPassed: true, checks: [{ name: "plains-party", passed: null, why: "a | b" }] })),
      { cause: "checks", branch: "feat/a", day: "2026-12-10", rerunPassed: true, checks: [{ name: "hop", passed: null, why: "" }] },
      { cause: "chromium", branch: "feat/a", day: "2026-12-10", rerunPassed: true, checks: [] },
      { cause: "log not read", branch: "feat/a", day: "2026-12-10", rerunPassed: false, checks: [] },
    ],
    merges: [
      { pr: 9, sha: "m1", conflicts: [] },
      { pr: 9, sha: "m2", conflicts: ["scripts/verify/feature-map.json", "shared/plains.ts"] },
      { pr: 10, sha: "m3", conflicts: ["scripts/verify/feature-map.json"] },
    ],
  });

  test("counts red, cancelled and rerun pull-request runs, and what a rerun cost", () => {
    expect(report).toContain("3 runs on pull requests, 1 on `main`; 56 runner-minutes in all.");
    expect(report).toContain("1 of 3 pull-request runs went red on their first attempt; 1 were cancelled by a newer push.");
    expect(report).toContain("1 runs were rerun, and 1 of them passed with no new commit. From the first red to the last verdict: median 20.0 min");
    expect(report).toContain("1 pull-request runs were on a head that is a merge of `main`: 16 runner-minutes.");
  });

  test(`marks a check with both verdicts on ${FIX_JOB_BRANCHES} branches, and not one on fewer`, () => {
    expect(report).toContain("| **plains-party** | 3 | 3 | 3 | 12-10 | a \\| b |");
    expect(report).toContain("| hop | 1 | 1 | 1 | 12-10 | - |");
    expect(report).toContain("Failed jobs by cause: checks 4, chromium 1, log not read 1. **1 failed job(s) had no log to read, so the table below is short by up to that many.**");
  });

  test("lists the files merges of main conflicted in, most often first", () => {
    expect(report).toContain("3 on 2 merged PRs: 1 merged cleanly");
    expect(report.indexOf("`scripts/verify/feature-map.json` | 2")).toBeGreaterThan(0);
    expect(report.indexOf("`scripts/verify/feature-map.json` | 2")).toBeLessThan(report.indexOf("`shared/plains.ts` | 1"));
  });

  test("says so when nothing failed and merges weren't replayed", () => {
    const quiet = renderCiReport({ since: "2026-12-08", runs: [], minutes: {}, failures: [], merges: null });
    expect(quiet).toContain("None.");
    expect(quiet).not.toContain("Merges of `main`");
    expect(quiet).not.toContain("had no log to read");
  });
});

describe("minutesBetween", () => {
  test("is null when a time is missing", () => {
    expect(minutesBetween("2026-12-10T00:00:00Z", "2026-12-10T00:03:00Z")).toBe(3);
    expect(minutesBetween(null, "2026-12-10T00:03:00Z")).toBeNull();
  });
});
