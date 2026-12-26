#!/usr/bin/env node
// Decides which routes CI's Web sweep should open for the current commit/PR,
// using scripts/verify/feature-map.json. Uses only Node built-ins so CI can
// run it before `npm ci` and skip installs entirely on static-only PRs.
import { appendFileSync, readFileSync } from "node:fs";
import { changedAgainst, planFiles, resolveDiffBase, seedGrowth } from "./lib/diffFiles.mjs";
import { shardCount } from "./lib/sweepShards.mjs";
import { allRoutes, formatSweepSummary, planSweep } from "./lib/verifyPlan.mjs";

const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
};
const hasFlag = (name) => process.argv.includes(`--${name}`);

const full = hasFlag("full");
const base = arg("base", "origin/main");
const githubOutput = arg("github-output", process.env.GITHUB_OUTPUT || null);
const stepSummary = process.env.GITHUB_STEP_SUMMARY || null;

const map = JSON.parse(readFileSync(new URL("./verify/feature-map.json", import.meta.url), "utf8"));

let plan;
let bumped = [];
let baseLabel = null;
let note = null;

if (full) {
  plan = planSweep({ changed: [], map, full: true });
} else {
  const diffBase = resolveDiffBase(base);
  if (!diffBase) {
    plan = {
      run: true,
      tier: "full",
      reasons: [`could not resolve diff base (${base}); running every screen`],
      unmapped: [],
      areas: Object.keys(map.areas),
      routes: allRoutes(map),
    };
  } else {
    baseLabel = `${base} @ ${diffBase.slice(0, 7)}`;
    const diff = changedAgainst(diffBase, map);
    bumped = diff.bumped;
    const planned = planFiles(diffBase, diff.files, diff.map);
    note = planned.note;
    plan = planSweep({ changed: planned.files, map: diff.map, seedOnlyAdds: (await seedGrowth(diffBase, diff.files)).seedOnlyAdds });
  }
}

const shards = plan.run ? Math.max(1, shardCount(plan.routes.length)) : 0;
const summary = `${formatSweepSummary(plan, { bumped, base: baseLabel })}${note ? `\n\n${note}` : ""}${
  shards > 0 ? `\n\nSplit across ${shards} job${shards === 1 ? "" : "s"}.` : ""
}`;
console.log(summary);

if (stepSummary) {
  appendFileSync(stepSummary, `${summary}\n`);
}

if (githubOutput) {
  const routesOut = plan.run && plan.tier === "scoped" ? plan.routes.join(",") : "";
  if (/[\r\n]/.test(routesOut)) {
    throw new Error("Sweep routes contain an unexpected newline");
  }
  // shards: the matrix CI's sweep jobs run, e.g. [1,2,3,4]; total is its length.
  const matrix = JSON.stringify(Array.from({ length: shards }, (_, index) => index + 1));
  appendFileSync(
    githubOutput,
    `run=${plan.run}\ntier=${plan.tier}\nroutes=${routesOut}\nshards=${matrix}\nshard-total=${shards}\n`,
  );
}
