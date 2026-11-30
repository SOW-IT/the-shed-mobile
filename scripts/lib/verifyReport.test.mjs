import { describe, expect, test } from "vitest";
import { formatHistory, historyEntry, runVerdict, summarizeHistory, summaryMarkdown } from "./verifyReport.mjs";

const check = (name, oks, extra = {}) => ({
  name, platform: "web", phase: "after", quarantine: null, nearLimit: false, slowestSeconds: 30,
  verdict: oks.every(Boolean) ? "pass" : oks.some(Boolean) ? "flaky" : "fail",
  runs: oks.map((ok) => ({ ok, seconds: 30, why: ok ? null : "broke" })), ...extra,
});
const report = (overrides = {}) => ({
  commit: "abcdef1234567890", dirty: false, branch: "chore/x", base: "origin/main", mergeBase: "1234567abc", repeat: 1,
  finishedAt: "2026-11-29T05:00:00.000Z", verdict: "pass",
  plan: { tier: "scoped", reasons: ["world: src/world.tsx"], unmapped: [] },
  steps: [{ name: "lint", status: "pass", seconds: 20, detail: "" }],
  checks: [], ...overrides,
});

describe("runVerdict", () => {
  test("passes with every step passed, warned or not run, and every counted check passed", () => {
    expect(runVerdict({ steps: [{ status: "pass" }, { status: "warn" }], checks: [check("a", [true])] })).toBe("pass");
  });
  test("fails on a failed step", () => {
    expect(runVerdict({ steps: [{ status: "pass" }, { status: "fail" }], checks: [] })).toBe("fail");
  });
  test("fails on a flaky check", () => {
    expect(runVerdict({ steps: [{ status: "pass" }], checks: [check("a", [true, false])] })).toBe("fail");
  });
  test("a quarantined failure doesn't count", () => {
    expect(runVerdict({ steps: [], checks: [check("a", [false], { quarantine: { owner: "o" } })] })).toBe("pass");
  });
});

describe("summaryMarkdown", () => {
  test("lists steps and checks, with the commit it judged", () => {
    const text = summaryMarkdown(report({
      verdict: "fail", repeat: 3,
      steps: [{ name: "lint", status: "fail", seconds: 20, detail: "2 | problems" }, { name: "after: iOS", status: "skip", detail: "not run: lint" }],
      checks: [check("mahjong", [true, false, true]), check("outfits", [false], { platform: "ios", quarantine: { owner: "night-bugs" } }), check("chat", [true], { nearLimit: true, slowestSeconds: 290 })],
    }));
    expect(text).toContain("# verify: scoped, failed");
    expect(text).toContain("Commit abcdef1234 on chore/x, against origin/main at 1234567.");
    expect(text).toContain("Each check ran 3 times in a row");
    expect(text).toContain("| lint | ✘ fail | 20s | 2 \\| problems |");
    expect(text).toContain("| after: iOS | – not run | -s | not run: lint |");
    expect(text).toContain("| mahjong | web | after | flaky | ✔✘✔ | 30s |");
    expect(text).toContain("| outfits | ios | after | fail, quarantined (night-bugs) | ✘ | 30s |");
    expect(text).toContain("| chat | web | after | pass | ✔ | 290s ⚠ near limit |");
    expect(text).toContain("- mahjong: broke");
  });

  test("says how much disk the run gave back, and nothing when it gave none", () => {
    const text = summaryMarkdown(report({ cleanup: ["after: removed 1.2 GB of Maestro's temp files (xcodebuild output)"] }));
    expect(text).toContain("Disk given back:\n\n- after: removed 1.2 GB of Maestro's temp files (xcodebuild output)");
    expect(summaryMarkdown(report())).not.toContain("Disk given back");
  });

  test("lists the screens that weren't the same before and after", () => {
    const text = summaryMarkdown(report({
      screens: [
        { platform: "web", name: "admin-world", verdict: "same", ratio: 0 },
        { platform: "web", name: "admin-calendar", verdict: "unexpected", ratio: 0.0512, diff: "diff/web/admin-calendar.png" },
        { platform: "ios", name: "admin-org", verdict: "noisy", reason: "the time", ratio: 0.002, diff: null },
      ],
    }));
    expect(text).toContain("Before and after compared pixel by pixel: 1 of 3 screens the same.");
    expect(text).toContain("| web `admin-calendar` | ✘ changed (the diff doesn't reach it) | 5.12% | `diff/web/admin-calendar.png` |");
    expect(text).toContain("| ios `admin-org` | noisy (the time) | 0.20% | - |");
  });

  test("says when the tree had uncommitted changes", () => {
    expect(summaryMarkdown(report({ dirty: true }))).toContain("plus uncommitted changes");
  });
});

describe("history", () => {
  const entry = (commit, finishedAt, checks, dirty = false) => historyEntry(report({ commit, finishedAt, dirty, checks }));

  test("keeps only what flake rates need", () => {
    expect(entry("c1", "2026-11-29T01:00:00Z", [check("a", [true])])).toEqual({
      schema: 1, commit: "c1", dirty: false, branch: "chore/x", finishedAt: "2026-11-29T01:00:00Z", verdict: "pass",
      checks: [{ name: "a", platform: "web", phase: "after", runs: [{ ok: true, seconds: 30 }] }],
    });
  });

  test("a commit that both passed and failed a check is flaky on it; uncommitted runs don't count", () => {
    const rows = summarizeHistory([
      entry("c1", "2026-11-29T01:00:00Z", [check("mahjong", [true]), check("hop", [true])]),
      entry("c1", "2026-11-29T02:00:00Z", [check("mahjong", [false]), check("hop", [true])]),
      entry("c2", "2026-11-29T03:00:00Z", [check("mahjong", [true, true])]),
      entry("c3", "2026-11-29T04:00:00Z", [check("hop", [true, false])], true),
    ]);
    expect(rows).toEqual([
      { name: "hop", platform: "web", runs: 4, passed: 3, slowestSeconds: 30, lastFailure: { at: "2026-11-29T04:00:00Z", commit: "c3" }, flakyCommits: 0, commits: 1 },
      { name: "mahjong", platform: "web", runs: 4, passed: 3, slowestSeconds: 30, lastFailure: { at: "2026-11-29T02:00:00Z", commit: "c1" }, flakyCommits: 1, commits: 2 },
    ]);
    expect(formatHistory(rows)).toBe([
      "check    platform  runs  failed   flaky on        slowest  last failure",
      "hop      web       4     1 (25%)  0 of 1 commits  30s      2026-11-29T04:00 c3",
      "mahjong  web       4     1 (25%)  1 of 2 commits  30s      2026-11-29T02:00 c1",
    ].join("\n"));
  });

  test("nothing recorded", () => {
    expect(formatHistory(summarizeHistory([]))).toBe("No check results recorded yet.");
  });
});
