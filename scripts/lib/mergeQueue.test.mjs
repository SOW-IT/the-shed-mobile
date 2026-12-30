import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// GitHub's merge queue tests each queued PR on a temporary
// `gh-readonly-queue/main/...` branch and merges only when main's required
// checks (`ci` and the Web sweep) report there, so ci.yml must run on
// `merge_group`. Nothing else may: the deploy chain (Release version → Convex
// Deploy (dev) → EAS Update, which deploys prod Convex) must start only from a push to
// main, once per merged commit, never from a queue branch.
const workflowDir = new URL("../../.github/workflows/", import.meta.url);
const workflows = readdirSync(workflowDir)
  .filter((name) => name.endsWith(".yml"))
  .map((name) => {
    const text = readFileSync(new URL(name, workflowDir), "utf8");
    // The top-level `on:` block: from `on:` to the next unindented line.
    const on = text.match(/^on:\n((?:[ \t]+.*\n|[ \t]*\n)*)/m)?.[1] ?? "";
    return { name, text, on };
  });
const byName = (name) => workflows.find((workflow) => workflow.name === name);

describe("merge queue triggers", () => {
  test("every workflow has an on: block", () => {
    for (const { name, on } of workflows) expect(`${name}: ${on.trim() ? "on" : "missing"}`).toBe(`${name}: on`);
  });

  test("ci.yml runs on merge groups, and only ci.yml does", () => {
    expect(byName("ci.yml").on).toMatch(/^ {2}merge_group:\n {4}types: \[checks_requested\]$/m);
    const others = workflows.filter(({ name, on }) => name !== "ci.yml" && /merge_group/.test(on)).map(({ name }) => name);
    expect(others).toEqual([]);
  });

  test("ci.yml keeps the two job names main's ruleset requires", () => {
    const { text } = byName("ci.yml");
    expect(text).toMatch(/^ {2}ci:\n/m);
    expect(text).toMatch(/^ {4}name: Web sweep \(affected screens on PRs, every screen on main\)$/m);
  });

  test("the review gate runs for a reviewer's words only, and nobody else's can take its place in the queue", () => {
    const { text } = byName("review-gate.yml");
    const reviewers = `contains(fromJSON('["coderabbitai[bot]", "greptile-apps[bot]"]'), github.event.comment.user.login || github.event.review.user.login)`;
    expect(text.replace(/\s+/g, " ")).toContain(`if: >- \${{ github.event_name == 'pull_request' || ((github.event_name != 'issue_comment' || github.event.issue.pull_request) && ${reviewers}) }}`);
    expect(text).toContain(`github.event_name != 'pull_request' && !${reviewers}\n    && format('-{0}', github.run_id)`);
  });

  test("the deploy chain starts only from a push to main", () => {
    const release = byName("release-version.yml").on;
    expect(release).toMatch(/^ {2}push:\n {4}branches: \[main\]$/m);
    expect(release).not.toMatch(/pull_request|merge_group/);
    const chained = workflows.filter(({ on }) => /^ {2}workflow_run:/m.test(on));
    expect(chained.map(({ name }) => name).sort()).toEqual([
      "convex-deploy-dev.yml",
      "deploy-web-dev.yml",
      "deploy-web.yml",
      "eas-update-legacy-retry.yml",
      "eas-update-legacy.yml",
      "eas-update.yml",
    ]);
    for (const { name, on } of chained) {
      expect(`${name}: ${on.match(/^ {4}branches: (.*)$/m)?.[1]}`).toBe(`${name}: [main]`);
      expect(on).not.toMatch(/^ {2}(push|pull_request|merge_group):/m);
    }
  });
});
