#!/usr/bin/env node
// A dry run of the deploy chain's start rule over real merges: reads the
// recent Release version runs from GitHub and main's history from git, and
// prints, for each commit main deployed, how many chains the old rule
// started for it and how many the current rule (convex-deploy-dev.yml,
// startsChain in scripts/lib/deployChain.mjs) starts. Publishes, deploys and
// posts nothing.
//
//   node scripts/deploy-chain-replay.mjs [--releases 30]
//
// Needs gh signed in, and origin/main fetched.
import { execFileSync } from "node:child_process";
import { replayChains } from "./lib/deployChain.mjs";

const arg = process.argv.indexOf("--releases");
const limit = arg > 0 ? Number(process.argv[arg + 1]) : 30;
const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

// main's first-parent history, oldest first: [{ sha, at, subject }]
const history = run("git", ["log", "--first-parent", "--format=%H %cI %s", "-400", "origin/main"])
  .trim()
  .split("\n")
  .map((line) => {
    const [sha, at, ...subject] = line.split(" ");
    return { sha, at: Date.parse(at), subject: subject.join(" ") };
  })
  .reverse();
const tipAt = (time) => history.filter((commit) => commit.at <= time).at(-1)?.sha;

const runs = [];
for (let page = 1; page <= 3; page++) {
  const { workflow_runs: batch } = JSON.parse(
    run("gh", ["api", `repos/{owner}/{repo}/actions/workflows/release-version.yml/runs?branch=main&per_page=100&page=${page}`])
  );
  runs.push(...batch);
  if (batch.length < 100) break;
}
const releaseRuns = runs
  .filter((r) => r.status === "completed")
  .map((r) => ({ upstreamSha: r.head_sha, mainSha: tipAt(Date.parse(r.updated_at)), event: r.event, conclusion: r.conclusion }));

const counts = replayChains(releaseRuns);
const releases = history.filter((commit) => /^chore\(release\): /.test(commit.subject)).slice(-limit);
console.log("| Release | Commit | Chains before | Chains now |");
console.log("| --- | --- | --- | --- |");
let wrong = 0;
for (const { sha, subject } of releases) {
  const { before, after } = counts.get(sha) ?? { before: 0, after: 0 };
  // The newest release always gets its chain; an older one gets one unless
  // the next merge overtook it before its Release version run finished.
  if (after > 1 || (sha === history.at(-1).sha && after !== 1)) wrong += 1;
  console.log(`| ${subject.replace("chore(release): ", "")} | ${sha.slice(0, 7)} | ${before} | ${after} |`);
}
console.log(wrong ? `\n${wrong} release(s) would not get exactly one chain.` : "\nNo release gets more than one chain, and main's tip gets one.");
process.exitCode = wrong ? 1 : 0;
