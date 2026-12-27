#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { commitForTheWebsite, deployRelease, releaseRequest } from "./lib/vercelRelease.mjs";

const TEAM = "team_BN2cAhJhnaYsx0CBERDsYOeF";
const PROJECT = "prj_GDhatLychoCm4yRy8b152beusHBE";
const LOOK_EVERY_MS = 10_000;
const GIVE_UP_AFTER_MS = 18 * 60_000;
const CALL_TIMEOUT_MS = 30_000;

const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.VERCEL_TOKEN;
if (!repo || !token) throw new Error("GITHUB_REPOSITORY and VERCEL_TOKEN must be set");

const started = Date.now();
const lines = (path, jq) =>
  execFileSync("gh", ["api", "--paginate", `repos/${repo}/actions/${path}`, "--jq", jq], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: CALL_TIMEOUT_MS })
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
const newestRuns = async function* () {
  for (let page = 1; ; page += 1) {
    const { workflow_runs: runs } = JSON.parse(execFileSync("gh", ["api", `repos/${repo}/actions/workflows/eas-update.yml/runs?branch=main&per_page=30&page=${page}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: CALL_TIMEOUT_MS }));
    if (runs.length === 0) return;
    yield* runs;
  }
};
const sha = await commitForTheWebsite({
  runs: newestRuns(),
  jobsOf: async (id) => lines(`runs/${id}/jobs?filter=all&per_page=100`, ".jobs[]|{steps}"),
  upstream: process.env.UPSTREAM_RUN,
});
if (sha === null) {
  console.log("::notice::EAS Update published nothing to phones, so the website stays as it is.");
  process.exit(0);
}
if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `WEB_SHA=${sha}\n`);

const send = async (method, path, body) => {
  const answer = await fetch(`https://api.vercel.com${path}?teamId=${TEAM}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  });
  return { status: answer.status, body: await answer.json().catch(() => null) };
};
const call = (method, path, body) => (method === "GET" ? send(method, path).catch(() => ({ status: 0, body: null })) : send(method, path, body));

const result = await deployRelease({ request: releaseRequest({ sha, repo, project: PROJECT }), call, wait: () => sleep(LOOK_EVERY_MS), outOfTime: () => Date.now() - started > GIVE_UP_AFTER_MS });
if (result.ok) console.log(`::notice title=Website released::theshed.sow.org.au serves ${sha.slice(0, 7)} (${result.id}).`);
else {
  console.log(`::error title=Website not updated::${result.why}`);
  process.exitCode = 1;
}
