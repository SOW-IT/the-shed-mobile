#!/usr/bin/env node
// Did an earlier run of this workflow already do this for this commit?
//
//   node scripts/deploy-once.mjs <workflow file> "<step name>"
//
// Exits 10 when an earlier run of <workflow file> on main ran "<step name>"
// successfully for DEPLOYED_SHA (and writes why to the job summary), 0 when
// it didn't, or when GitHub couldn't be asked: this is the second guard
// against running a merge's chain twice (convex-deploy-dev.yml is the first),
// so it never holds back the only run. The workflows call it only for
// workflow_run events; a run by hand always goes ahead.
//
//   DEPLOYED_SHA, GITHUB_RUN_ID, GITHUB_REPOSITORY, GH_TOKEN (for gh)
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { earlierDone, onceSummary } from "./lib/deployChain.mjs";

const [workflow, step] = process.argv.slice(2);
const sha = process.env.DEPLOYED_SHA;
const runId = process.env.GITHUB_RUN_ID;
const runAttempt = process.env.GITHUB_RUN_ATTEMPT ?? "1";
const repo = process.env.GITHUB_REPOSITORY;
const summary = process.env.GITHUB_STEP_SUMMARY;

const gh = (path) => JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

try {
  if (!workflow || !step || !sha || !repo) throw new Error("usage: deploy-once.mjs <workflow file> <step name>, with DEPLOYED_SHA and GITHUB_REPOSITORY set");
  const runs = gh(`repos/${repo}/actions/workflows/${workflow}/runs?head_sha=${sha}&per_page=100`).workflow_runs ?? [];
  const jobsByRun = {};
  for (const run of runs) {
    // This run too: an earlier attempt of it may have done it already.
    if (run.head_branch !== "main") continue;
    jobsByRun[run.id] = gh(`repos/${repo}/actions/runs/${run.id}/jobs?filter=all&per_page=100`).jobs ?? [];
  }
  const run = earlierDone({ runs, jobsByRun, sha, runId, runAttempt, step });
  if (run) {
    console.log(`::notice title=Already done::${workflow} already did "${step}" for ${sha.slice(0, 7)} in run ${run.id}, so this run stops.`);
    if (summary) appendFileSync(summary, onceSummary({ workflow, sha, run }));
    process.exit(10);
  }
  console.log(`No earlier run of ${workflow} did "${step}" for ${sha.slice(0, 7)}.`);
} catch (error) {
  console.log(`::warning::Couldn't check for an earlier run, so this one goes ahead: ${error instanceof Error ? error.message : String(error)}`);
}
