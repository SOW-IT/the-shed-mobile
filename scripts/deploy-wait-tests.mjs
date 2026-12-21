#!/usr/bin/env node
// Holds a release until its commit has passed the `ci` job on main: lint,
// knip, typecheck and the unit tests (testsVerdict in lib/deployChain.mjs).
// eas-update.yml runs it before prod Convex, the Plains room and the publish.
// Two pull requests can each pass alone and break main together (#1028 and
// #1029): 2.17.208 reached phones with main's typecheck failing.
//
// Writes outcome=passed|failed|superseded|unknown to GITHUB_OUTPUT. "unknown"
// is no answer within WAIT_MINUTES, and holds the release like a failure. A run
// by hand doesn't wait: it is the way to release past a failure on purpose.
//
//   DEPLOYED_SHA, GITHUB_EVENT_NAME, GITHUB_REPOSITORY, GH_TOKEN (for gh)
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { testsVerdict } from "./lib/deployChain.mjs";

// main's CI runs queue one behind another: the slowest of 37 releases on
// 17-21 Dec 2026 had its answer 32 minutes after the merge.
const WAIT_MINUTES = 60;
const LOOK_EVERY_MS = 15_000;

const sha = process.env.DEPLOYED_SHA;
const repo = process.env.GITHUB_REPOSITORY;
const event = process.env.GITHUB_EVENT_NAME;
const output = process.env.GITHUB_OUTPUT;
if (!sha || !repo) throw new Error("DEPLOYED_SHA and GITHUB_REPOSITORY must be set");

const gh = (path) => JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

const look = () => {
  const mainSha = gh(`repos/${repo}/commits/main`).sha;
  const runs = gh(`repos/${repo}/actions/workflows/ci.yml/runs?head_sha=${sha}&branch=main&event=push&per_page=20`).workflow_runs;
  return testsVerdict({
    sha,
    mainSha,
    runs: runs.map((run) => ({ ...run, jobs: gh(`repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`).jobs })),
  });
};

const wait = async () => {
  const until = Date.now() + WAIT_MINUTES * 60_000;
  for (;;) {
    try {
      const verdict = look();
      if (verdict !== "waiting") return verdict;
    } catch (error) {
      console.log(`::warning::Couldn't read the tests' result, so looking again: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
    }
    if (Date.now() + LOOK_EVERY_MS > until) return "unknown";
    await sleep(LOOK_EVERY_MS);
  }
};

const SAYS = {
  passed: `::notice::${sha.slice(0, 7)} passed ci on main, so its release goes ahead.`,
  superseded: `::notice::main moved past ${sha.slice(0, 7)} while its tests ran, so the release of main's tip deploys it.`,
  failed: `::error title=Release held back::${sha.slice(0, 7)} failed ci on main, so prod and phones stay on the last release. A flake: rerun ci, then this run's failed jobs. Otherwise merge the fix.`,
  unknown: `::error title=Release held back::ci gave no result for ${sha.slice(0, 7)} in ${WAIT_MINUTES} minutes, so prod and phones stay on the last release. Once it has passed, rerun this run's failed jobs.`,
};

const byHand = event === "workflow_dispatch";
const outcome = byHand ? "passed" : await wait();
console.log(byHand ? "::warning title=Not waiting for the tests::Run by hand, so this releases whatever ci says about the commit." : SAYS[outcome]);
if (output) appendFileSync(output, `outcome=${outcome}\n`);
