#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { updateVerdict } from "./lib/deployChain.mjs";
import { PUBLISH_STEP } from "./lib/vercelRelease.mjs";

const WAIT_MINUTES = Number(process.env.WAIT_MINUTES ?? 60);
const LOOK_EVERY_MS = 30_000;

const sha = process.env.DEPLOYED_SHA;
const repo = process.env.GITHUB_REPOSITORY;
const output = process.env.GITHUB_OUTPUT;
const gatePassed = process.env.GATE_RESULT === "success";
if (!sha || !repo) throw new Error("DEPLOYED_SHA and GITHUB_REPOSITORY must be set");

const gh = (...args) => JSON.parse(execFileSync("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 20_000 }));
const everyPage = (path, key) => gh("--paginate", "--slurp", path).flatMap((page) => page[key]);

const look = () => {
  const mainSha = gh(`repos/${repo}/commits/main`).sha;
  if (mainSha !== sha) return updateVerdict({ sha, mainSha, runs: [], jobsByRun: {} });
  if (!gatePassed) return "gate-failed";
  const runs = everyPage(`repos/${repo}/actions/workflows/eas-update.yml/runs?head_sha=${sha}&branch=main&per_page=100`, "workflow_runs");
  const jobsByRun = Object.fromEntries(runs.map(({ id }) => [id, everyPage(`repos/${repo}/actions/runs/${id}/jobs?filter=all&per_page=100`, "jobs")]));
  return updateVerdict({ sha, mainSha, runs, jobsByRun, step: PUBLISH_STEP });
};

const wait = async () => {
  const until = Date.now() + WAIT_MINUTES * 60_000;
  for (;;) {
    try {
      const verdict = look();
      if (verdict !== "waiting") return verdict;
    } catch (error) {
      console.log(`::warning::Couldn't read EAS Update's runs, so looking again: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
    }
    if (Date.now() + LOOK_EVERY_MS > until) return "unknown";
    await sleep(LOOK_EVERY_MS);
  }
};

const SAYS = {
  "gate-failed": `::notice::The compatibility check didn't pass for ${sha.slice(0, 7)}, so there is no update to wait for.`,
  published: `::notice::EAS Update published ${sha.slice(0, 7)}, so prod Convex has it and the older builds can get it.`,
  superseded: `::notice::main moved past ${sha.slice(0, 7)}, so the run for main's tip publishes for the older builds.`,
  unknown: `::error title=Older builds held back::EAS Update hasn't published ${sha.slice(0, 7)} after ${WAIT_MINUTES} minutes, so the older builds don't get it. Once it has, choose Re-run failed jobs here.`,
};

const outcome = await wait();
console.log(SAYS[outcome]);
if (output) appendFileSync(output, `outcome=${outcome}\n`);
process.exitCode = outcome === "unknown" ? 1 : 0;
