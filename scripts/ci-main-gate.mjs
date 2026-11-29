#!/usr/bin/env node
// The "Main gate" job of .github/workflows/ci.yml: says whether this push to
// main is tested here or by its release commit's run (scripts/lib/mainCiGate.mjs).
// Needs HEAD and its parent checked out (fetch-depth: 2).
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { mainCiGate } from "./lib/mainCiGate.mjs";

let pending = "unknown";
try {
  pending = execFileSync("node", ["scripts/release-version.mjs", "pending", "HEAD"], { encoding: "utf8" }).trim();
} catch (error) {
  console.log(`::warning::release-version.mjs pending failed (${String(error.message).split("\n")[0]}), so this run tests the commit.`);
}

const { run, reason } = mainCiGate({
  event: process.env.GITHUB_EVENT_NAME,
  ref: process.env.GITHUB_REF,
  pending,
  releaseConfigured: process.env.RELEASE_CONFIGURED,
});

console.log(`run=${run}: ${reason}`);
console.log(`::notice title=${run ? "Testing this commit" : "Left to the release commit's run"}::${reason}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `run=${run}\n`);
