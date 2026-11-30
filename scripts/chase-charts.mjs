#!/usr/bin/env node
// Draws Garden Dash's pace charts from the game's own tuning: speed against
// time into a run (now and before), and how the gaps between corners are
// spread. Writes garden-dash-speed.svg and garden-dash-gaps.svg.
//
//   node scripts/chase-charts.mjs [out dir, default .charts]
//
// The drawing is src/lib/games/chaseCharts.ts; this runs it through its test,
// which loads the TypeScript the way the rest of the tests do.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const out = resolve(process.argv[2] ?? ".charts");
const run = spawnSync("npx", ["vitest", "run", "src/lib/games/chaseCharts.test.ts"], {
  stdio: "inherit",
  env: { ...process.env, CHASE_CHARTS_OUT: out },
});
if (run.status === 0) console.log(`Charts in ${out}`);
process.exit(run.status ?? 1);
