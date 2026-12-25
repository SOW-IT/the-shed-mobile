// scripts/deploy-wait-tests.mjs run for real, with a `gh` that answers from files.
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { expect, test } from "vitest";

const SHA = "b".repeat(40);

/** The outcome it writes when GitHub says this of the commit's run of ci.yml and of that run's jobs. */
const outcome = (status, jobs) => {
  const dir = mkdtempSync(join(tmpdir(), "deploy-wait-"));
  const run = { id: 7, head_sha: SHA, head_branch: "main", event: "push", status };
  const answers = { "commits/main": [{ sha: SHA }], "workflows/ci.yml/runs": [run], "runs/7/jobs": jobs };
  writeFileSync(join(dir, "gh"), `#!/usr/bin/env node\nconst answers = ${JSON.stringify(answers)};\nconst path = process.argv.find((arg) => arg.startsWith("repos/"));\nfor (const item of Object.entries(answers).find(([part]) => path.includes(part))[1]) console.log(JSON.stringify(item));\n`);
  chmodSync(join(dir, "gh"), 0o755);
  const output = join(dir, "output");
  execFileSync("node", ["scripts/deploy-wait-tests.mjs"], {
    env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, DEPLOYED_SHA: SHA, GITHUB_REPOSITORY: "o/r", GITHUB_OUTPUT: output, UPSTREAM_RUN: "", SKIP_CHECKS: "" },
    timeout: 10_000,
  });
  return readFileSync(output, "utf8").trim();
};

// GitHub calls a whole run "pending" while its screen sweep waits for the last release's, though `ci` has finished:
// 2.17.285 passed its tests at 13:32 on 25 Dec 2026, and its deploy waited until 13:52.
test("ci's answer counts while the rest of its run is still waiting its turn", () => {
  const ci = { name: "ci", status: "completed" };
  for (const status of ["pending", "queued", "in_progress"]) {
    expect(outcome(status, [{ ...ci, conclusion: "success" }, { name: "Sweep screens (shard 1 of 6)", status: "pending", conclusion: null }])).toBe("outcome=passed");
  }
  expect(outcome("pending", [{ ...ci, conclusion: "failure" }])).toBe("outcome=failed");
});
