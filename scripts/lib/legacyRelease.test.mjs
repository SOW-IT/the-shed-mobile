import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, expect, test } from "vitest";

const SHA = "b".repeat(40);

const withGitHub = (script, answers, env) => {
  const dir = mkdtempSync(join(tmpdir(), "legacy-release-"));
  const gh = `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
const args = process.argv.slice(2);
if (args.includes("POST")) return appendFileSync(${JSON.stringify(join(dir, "posted"))}, args.at(-1));
const answers = ${JSON.stringify(answers)};
console.log(JSON.stringify(Object.entries(answers).find(([part]) => args.at(-1).includes(part))[1]));
`;
  writeFileSync(join(dir, "gh"), gh);
  chmodSync(join(dir, "gh"), 0o755);
  const output = join(dir, "output");
  const { status } = spawnSync("node", [script], {
    env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, GITHUB_REPOSITORY: "o/r", GITHUB_OUTPUT: output, ...env },
    timeout: 10_000,
  });
  const read = (file) => (existsSync(file) ? readFileSync(file, "utf8").trim() : "");
  return { status, output: read(output), posted: read(join(dir, "posted")) };
};

describe("legacy-wait-update.mjs", () => {
  const wait = (conclusion, mainSha = SHA) =>
    withGitHub(
      "scripts/legacy-wait-update.mjs",
      {
        "commits/main": { sha: mainSha },
        "workflows/eas-update.yml/runs": { workflow_runs: [{ id: 7, head_sha: SHA, head_branch: "main" }] },
        "runs/7/jobs": { jobs: [{ steps: [{ name: "Publish to the production channel", conclusion }] }] },
      },
      { DEPLOYED_SHA: SHA, WAIT_MINUTES: "0" }
    );

  test("passes once EAS Update has published the commit, and fails when it never does", () => {
    expect(wait("success")).toMatchObject({ status: 0, output: "outcome=published" });
    expect(wait("failure")).toMatchObject({ status: 1, output: "outcome=unknown" });
  });

  test("stands aside when main has moved on", () => {
    expect(wait("success", "newer")).toMatchObject({ status: 0, output: "outcome=superseded" });
  });
});

describe("legacy-retry.mjs", () => {
  const retry = (smoke) =>
    withGitHub(
      "scripts/legacy-retry.mjs",
      {
        "runs/9/jobs": { jobs: [{ conclusion: "success", runner_id: 3, steps: [{}] }, smoke] },
        "runs/9": { conclusion: "failure", run_attempt: 1, head_sha: SHA },
        "commits/main": { sha: SHA },
      },
      { RUN_ID: "9" }
    );

  test("runs the unfinished jobs again only when GitHub had no runner", () => {
    expect(retry({ conclusion: "cancelled", runner_id: 0, steps: [] })).toMatchObject({ status: 0, posted: "repos/o/r/actions/runs/9/rerun-failed-jobs" });
    expect(retry({ conclusion: "failure", runner_id: 4, steps: [{}] })).toMatchObject({ status: 0, posted: "" });
  });
});
