#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { gateStatus, loadCoverage, overrideFromLabels } from "./lib/coderabbitCoverage.mjs";

const CONTEXT = "CodeRabbit review (big PRs)";

const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 28 });
const number = process.argv[2] ?? process.env.PR_NUMBER;
if (!/^\d+$/.test(number ?? "")) {
  console.error("usage: node scripts/review-gate.mjs <pr-number> [--dry-run]");
  process.exit(2);
}
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? gh(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]).trim()).split("/");
const pr = JSON.parse(gh(["api", `repos/${owner}/${repo}/pulls/${number}`, "--jq", "{head: .head.sha, base: .base.ref, state, labels: [.labels[].name]}"]));
if (pr.state !== "open") {
  console.log(`#${number} is ${pr.state}; nothing to gate.`);
  process.exit(0);
}

const coverage = loadCoverage({ gh, owner, repo, number, head: pr.head, base: pr.base, override: overrideFromLabels(pr.labels) });
const { state, description } = gateStatus(coverage);
console.log(`#${number} ${pr.head.slice(0, 7)}: ${state}: ${description}`);
if (process.argv.includes("--dry-run")) process.exit(0);

gh([
  "api",
  `repos/${owner}/${repo}/statuses/${pr.head}`,
  "-f",
  `state=${state}`,
  "-f",
  `context=${CONTEXT}`,
  "-f",
  `description=${description}`,
  "-f",
  `target_url=https://github.com/${owner}/${repo}/pull/${number}`,
]);
