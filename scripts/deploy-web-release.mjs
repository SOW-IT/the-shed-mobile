#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { commitForTheWebsite, deployRelease, releaseRequest } from "./lib/vercelRelease.mjs";

const TEAM = "team_BN2cAhJhnaYsx0CBERDsYOeF";
const PROJECT = "prj_GDhatLychoCm4yRy8b152beusHBE";
const LOOK_EVERY_MS = 10_000;
const LOOKS = 120;
const CALL_TIMEOUT_MS = 30_000;

const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.VERCEL_TOKEN;
if (!repo || !token) throw new Error("GITHUB_REPOSITORY and VERCEL_TOKEN must be set");

const gh = (path) => JSON.parse(execFileSync("gh", ["api", `repos/${repo}/actions/${path}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: CALL_TIMEOUT_MS }));
const sha = await commitForTheWebsite({
  runs: gh("workflows/eas-update.yml/runs?branch=main&status=completed&per_page=50").workflow_runs,
  jobsOf: async (id) => gh(`runs/${id}/jobs?filter=all&per_page=100`).jobs,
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

const result = await deployRelease({ request: releaseRequest({ sha, repo, project: PROJECT }), call, wait: () => sleep(LOOK_EVERY_MS), tries: LOOKS });
if (result.ok) console.log(`::notice title=Website released::theshed.sow.org.au serves ${sha.slice(0, 7)} (${result.id}).`);
else {
  console.log(`::error title=Website not released::${result.why} theshed.sow.org.au stays on the last release.`);
  process.exitCode = 1;
}
