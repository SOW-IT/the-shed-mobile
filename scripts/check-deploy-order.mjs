#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { backendFirstFindings, describeFinding, parseDiff } from "./lib/deployOrder.mjs";

const base = process.argv[2] ?? process.env.BASE_SHA ?? "origin/main";
const patch = execFileSync("git", ["-c", "core.quotepath=false", "diff", "--no-renames", "-U0", `${base}...HEAD`], {
  encoding: "utf8",
  maxBuffer: 1 << 28,
});
const findings = backendFirstFindings(parseDiff(patch));

if (findings.length === 0) {
  console.log(`Backend first: nothing in ${base}...HEAD adds a Convex function or value that the app already uses.`);
  process.exit(0);
}

const lines = findings.map(describeFinding);
for (const line of lines) console.log(`::error title=Backend first::${line}`);
console.log(`
${findings.length} backend addition(s) are already used by app code in the same PR:
${lines.map((line) => `  - ${line}`).join("\n")}

A merge to main publishes the app over the air before prod Convex deploys, so
for a few minutes phones would call a function prod doesn't have or send a
value its validators refuse (a refused game score is dropped from the phone's
queue). Move the Convex part into its own PR and merge that first, as #617 and
#629 did (AGENTS.md, "Backend first"). If the app can't reach these calls until
a later PR, or handles their failure, add the label deploy-order-ok.`);
process.exit(1);
