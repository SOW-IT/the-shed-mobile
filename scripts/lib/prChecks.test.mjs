import { describe, expect, it } from "vitest";
import { requiredNotPassed, verifyWebCheck } from "./prChecks.mjs";

const SWEEP = "Web sweep (affected screens on PRs, every screen on main)";

describe("requiredNotPassed", () => {
  it("is empty once both CI jobs have succeeded", () => {
    expect(requiredNotPassed([{ name: "ci", state: "SUCCESS" }, { name: SWEEP, state: "SUCCESS" }, { name: "CodeRabbit", state: "SKIPPED" }])).toEqual([]);
  });

  it("names a job that hasn't appeared yet, even when another check has passed", () => {
    expect(requiredNotPassed([{ name: "Vercel", state: "SUCCESS" }])).toEqual(["ci", "Web sweep"]);
    expect(requiredNotPassed([{ name: "ci", state: "SUCCESS" }])).toEqual(["Web sweep"]);
  });

  it("doesn't count a skipped, neutral or running job as passed", () => {
    expect(requiredNotPassed([{ name: "ci", state: "SKIPPED" }, { name: SWEEP, state: "NEUTRAL" }])).toEqual(["ci", "Web sweep"]);
    expect(requiredNotPassed([{ name: "ci", state: "IN_PROGRESS" }, { name: SWEEP, state: "SUCCESS" }])).toEqual(["ci"]);
  });
});

describe("verifyWebCheck", () => {
  const VERIFY = "Verify web (area checks, before and after)";

  it("finds the check and its run, not its shard or plan jobs", () => {
    const checks = [
      { name: "Plan web verify", state: "SUCCESS", url: "https://github.com/o/r/actions/runs/7/job/1" },
      { name: "Verify shard (checks: hop)", state: "FAILURE", url: "https://github.com/o/r/actions/runs/7/job/2" },
      { name: VERIFY, state: "SUCCESS", url: "https://github.com/o/r/actions/runs/7/job/3" },
    ];
    expect(verifyWebCheck(checks)).toEqual({ state: "SUCCESS", url: "https://github.com/o/r/actions/runs/7/job/3", runId: "7" });
  });

  it("is null when the head has no such check", () => {
    expect(verifyWebCheck([{ name: "ci", state: "SUCCESS" }])).toBeNull();
  });

  it("doesn't change which checks main requires", () => {
    expect(requiredNotPassed([{ name: VERIFY, state: "SUCCESS" }])).toEqual(["ci", "Web sweep"]);
  });
});
