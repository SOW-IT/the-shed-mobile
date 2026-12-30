#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { retriesUnstarted } from "./lib/deployChain.mjs";

const repo = process.env.GITHUB_REPOSITORY;
const id = process.env.RUN_ID;
if (!repo || !id) throw new Error("GITHUB_REPOSITORY and RUN_ID must be set");

const gh = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const read = (path, ...flags) => JSON.parse(gh(...flags, `repos/${repo}/${path}`));

const run = read(`actions/runs/${id}`);
const jobs = read(`actions/runs/${id}/jobs?per_page=100`, "--paginate", "--slurp").flatMap((page) => page.jobs);
if (retriesUnstarted({ run, jobs, mainSha: read("commits/main").sha })) {
  gh("-X", "POST", `repos/${repo}/actions/runs/${id}/rerun-failed-jobs`);
  console.log(`::notice::GitHub found no runner for a job of run ${id}, so its unfinished jobs run once more.`);
} else {
  console.log(`Run ${id} isn't one to run again.`);
}
