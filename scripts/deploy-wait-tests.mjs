#!/usr/bin/env node
// Holds a release until its commit has passed the `ci` job on main: lint,
// knip, typecheck and the unit tests (testsVerdict in lib/deployChain.mjs).
// convex-deploy-dev.yml runs it before dev Convex, so nothing after it starts
// early; deploy-web-dev.yml and eas-update.yml (before prod Convex, the Plains
// room and the publish) run it again, as they follow a dev deploy that failed
// too. By then ci has answered, so they don't wait. They name that dev run in
// UPSTREAM_RUN: one that was held for its tests holds them as well, and one
// being rerun is waited for.
// Two pull requests can each pass alone and break main together (#1028 and
// #1029): 2.17.208 reached phones with main's typecheck failing.
//
// Writes outcome=passed|failed|held|superseded|unknown to GITHUB_OUTPUT. "unknown"
// is no answer within WAIT_MINUTES, and holds the release like a failure.
// SKIP_CHECKS=true releases whatever ci says: EAS Update's skip_checks input,
// for a run by hand.
//
// After a flake: rerun ci, then the failed job of Convex Deploy (dev), and the
// rest of the chain follows.
//
//   DEPLOYED_SHA, GITHUB_REPOSITORY, GH_TOKEN (for gh), UPSTREAM_RUN,
//   SKIP_CHECKS
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { testsVerdict, upstreamVerdict } from "./lib/deployChain.mjs";

// ci runs about 10 minutes, after waiting for one of the 20 runners the
// repository shares. That took over an hour with ten pull requests queued
// (25 Dec 2026), so at 60 this gave up on 2.17.269 four minutes before its
// tests passed. The workflows' own limits (190) are longer, so this is what gives
// up, and it says why.
const WAIT_MINUTES = 180;
// ci takes about 10 minutes, so the first looks are the likeliest to be early.
// Up to 5 calls a look, out of the budget the whole repository's jobs share.
const LOOK_EVERY_MS = 30_000;
const SLOW_LOOK_EVERY_MS = 60_000;
const SLOW_AFTER_MINUTES = 15;
const CALL_TIMEOUT_MS = 20_000;

const sha = process.env.DEPLOYED_SHA;
const repo = process.env.GITHUB_REPOSITORY;
const output = process.env.GITHUB_OUTPUT;
if (!sha || !repo) throw new Error("DEPLOYED_SHA and GITHUB_REPOSITORY must be set");

const upstream = process.env.UPSTREAM_RUN;

const gh = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: CALL_TIMEOUT_MS });
/** Every item of a list, from all its pages. */
const list = (path, key) =>
  gh("--paginate", path, "--jq", `.${key}[]`)
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
const jobsOf = (id) => list(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`, "jobs");

const look = () => {
  const mainSha = JSON.parse(gh(`repos/${repo}/commits/main`)).sha;
  if (mainSha !== sha) return testsVerdict({ sha, mainSha, runs: [] });
  if (upstream) {
    // The jobs first: a rerun that starts between the two calls then still shows in the run's status.
    const jobs = jobsOf(upstream);
    const follows = upstreamVerdict(JSON.parse(gh(`repos/${repo}/actions/runs/${upstream}`)), jobs);
    if (follows) return follows;
  }
  const runs = list(`repos/${repo}/actions/workflows/ci.yml/runs?head_sha=${sha}&branch=main&event=push&per_page=100`, "workflow_runs");
  // Whatever a run's status: GitHub calls one "pending" while its screen sweep waits for the last release's, though
  // its ci has finished. 2.17.285 waited 20 minutes that way, and was overtaken (25 Dec 2026).
  return testsVerdict({ sha, mainSha, runs: runs.map((run) => ({ ...run, jobs: jobsOf(run.id) })) });
};

const wait = async () => {
  const started = Date.now();
  const until = started + WAIT_MINUTES * 60_000;
  for (;;) {
    try {
      const verdict = look();
      if (verdict !== "waiting") return verdict;
    } catch (error) {
      console.log(`::warning::Couldn't read the tests' result, so looking again: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
    }
    const pause = Date.now() - started > SLOW_AFTER_MINUTES * 60_000 ? SLOW_LOOK_EVERY_MS : LOOK_EVERY_MS;
    if (Date.now() + pause > until) return "unknown";
    await sleep(pause);
  }
};

const SAYS = {
  passed: `::notice::${sha.slice(0, 7)} passed ci on main, so its deploy goes ahead.`,
  superseded: `::notice::main moved past ${sha.slice(0, 7)} while its tests ran, so the release of main's tip deploys it.`,
  failed: `::error title=Release held back::${sha.slice(0, 7)} failed ci on main, so this deploys nothing. A flake: choose Re-run failed jobs on ci's run (ci alone fails again), then the failed job of Convex Deploy (dev), and the rest follows. Otherwise merge the fix.`,
  held: `::error title=Release held back::Convex Deploy (dev) was held for the tests of ${sha.slice(0, 7)} and hasn't run since, so this deploys nothing. Once ci has passed, rerun that run's failed job, and the rest follows.`,
  unknown: `::error title=Release held back::ci gave no result for ${sha.slice(0, 7)} in ${WAIT_MINUTES} minutes, so this deploys nothing. Once it has passed, rerun the failed job of Convex Deploy (dev), and the rest follows.`,
};

const skip = process.env.SKIP_CHECKS === "true";
const outcome = skip ? "passed" : await wait();
console.log(skip ? "::warning title=Not waiting for the tests::Run with skip_checks, so this releases whatever ci says about the commit." : SAYS[outcome]);
if (output) appendFileSync(output, `outcome=${outcome}\n`);
