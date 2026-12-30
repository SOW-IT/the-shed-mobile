#!/usr/bin/env node
// Runs the unit tests and the lint a pull request can change, in CI's `ci` job (.github/workflows/ci.yml;
// scripts/lib/ciUnits.mjs says what that is). Without a base, on main and in the merge queue, it runs them all.
//
//   BASE=HEAD^1 node scripts/ci-units.mjs plan   prints the plan, and writes `backend` for the coverage step to read
//   BASE=HEAD^1 node scripts/ci-units.mjs test   the tests that need no coverage
//   BASE=HEAD^1 node scripts/ci-units.mjs lint
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { lintCommands, planUnits, READS_FILES, unitCommands } from "./lib/ciUnits.mjs";

const base = process.env.BASE ?? "";
const lines = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\n").filter(Boolean);
// --no-renames: a file moved out of convex/ is a change to convex/.
const plan = planUnits(base ? lines("diff", "--name-only", "--no-renames", base, "HEAD") : null);
const run = (commands) => {
  // Every command runs even when one before it failed, so one run reports them all.
  const failed = commands.filter((args) => {
    console.log(`$ npx ${args.join(" ")}`);
    return spawnSync("npx", args, { stdio: "inherit" }).status !== 0;
  });
  process.exitCode = failed.length === 0 ? 0 : 1;
};

const LINT_HEAP = "--max-old-space-size=6144 --max-semi-space-size=64";
const runTogether = async (commands) => {
  const results = await Promise.all(
    commands.map(async (args) => {
      const child = spawn("npx", args, { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_OPTIONS: LINT_HEAP } });
      let output = "";
      for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (output += chunk));
      const status = await new Promise((resolve) => child.on("error", () => resolve(1)).on("close", resolve));
      console.log(`$ npx ${args.join(" ")}\n${output}`);
      return status;
    })
  );
  process.exitCode = results.every((status) => status === 0) ? 0 : 1;
};

const mode = process.argv[2];
if (mode === "plan") {
  console.log(
    plan.all
      ? "Everything runs."
      : `Only the tests this change can reach run${plan.backend ? "." : ", and convex/ and shared/ aren't linted or measured for coverage: nothing in them changed."}`
  );
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `backend=${plan.backend}\n`);
} else if (mode === "test") {
  const readers = lines("ls-files", "convex/*.test.*", "shared/*.test.*", "src/*.test.*").filter((file) => READS_FILES.test(readFileSync(file, "utf8")));
  run(unitCommands(plan, readers, base));
} else if (mode === "lint") {
  await runTogether(lintCommands(plan));
} else {
  throw new Error("ci-units.mjs plan | test | lint");
}
