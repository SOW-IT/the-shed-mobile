#!/usr/bin/env node
// CI's `ci` job runs lint, the Expo version check, knip and the typecheck
// while the unit tests run, on the same runner (.github/workflows/ci.yml).
// One after another they took 8.6 minutes (3-4 Dec: lint 140 s, typecheck
// 38 s, unit tests 288 s), and `ci` was the last check on a third of green
// PR runs. A second job would do the same, but the org runs 20 jobs at once
// and full PR runs already queue for them (#685 made `ci` one job for that).
//
//   node scripts/ci-alongside.mjs start "<command>" ...   starts them in the background, one after another;
//                                                         "--" between two starts what follows it at the same time
//   node scripts/ci-alongside.mjs wait                    waits for them, prints each one's output, fails if any did
//
// Every command runs even when one before it failed, so one run reports them
// all, as the separate steps did. CI_ALONGSIDE_DIR (default
// node_modules/.cache/ci-alongside, which git and the linters skip) holds
// each command's output, progress.json (the commands finished so far and those
// running), and, once all have finished, results.json. If one stalls past
// the wait, wait still prints the finished ones' output and the stalled one's
// output so far, and names it.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { STEP, summary } from "./lib/ciAlongside.mjs";

const DIR = process.env.CI_ALONGSIDE_DIR ?? "node_modules/.cache/ci-alongside";
const RESULTS = join(DIR, "results.json");
const PROGRESS = join(DIR, "progress.json");
// Moved into place whole: `wait` reads results.json the moment it exists, and a file still being written parses as nothing.
const writeWhole = (file, value) => {
  writeFileSync(`${file}.part`, JSON.stringify(value, null, 2));
  renameSync(`${file}.part`, file);
};
const [mode, ...commands] = process.argv.slice(2);

if (mode === "start") {
  if (commands.length === 0) throw new Error("start needs the commands to run");
  mkdirSync(DIR, { recursive: true });
  const child = spawn(process.execPath, [process.argv[1], "run", ...commands], { detached: true, stdio: "ignore", env: process.env });
  child.unref();
  console.log(`Running alongside the next steps: ${commands.join("; ")}`);
} else if (mode === "run") {
  const queues = [[]];
  for (const [index, command] of commands.entries()) {
    if (command === "--") queues.push([]);
    else queues.at(-1).push({ index, command, log: join(DIR, `${index}.log`) });
  }
  const finished = [];
  const running = new Set();
  // In the order the commands were given, whichever finished first.
  const results = () => finished.toSorted((a, b) => a.index - b.index).map(({ index: _, ...result }) => result);
  const note = () => writeWhole(PROGRESS, { results: results(), running: [...running] });
  const runOne = async ({ index, command, log }) => {
    const out = openSync(log, "w");
    const started = Date.now();
    const job = { command, log, started };
    running.add(job);
    note();
    const status = await new Promise((resolve) => {
      const child = spawn(command, { shell: true, stdio: ["ignore", out, out] });
      child.on("error", () => resolve(1));
      child.on("close", (code) => resolve(code ?? 1));
    });
    running.delete(job);
    finished.push({ index, command, log, status, seconds: Math.round((Date.now() - started) / 1000) });
    note();
  };
  await Promise.all(
    queues.map(async (queue) => {
      for (const job of queue) await runOne(job);
    })
  );
  writeWhole(RESULTS, results());
} else if (mode === "wait") {
  const minutes = Number(process.env.CI_ALONGSIDE_WAIT_MINUTES ?? 15);
  const deadline = Date.now() + minutes * 60_000;
  const printLogs = (results) => {
    for (const result of results) {
      console.log(`::group::${result.status === 0 ? "✓" : "✘"} ${result.command} (${result.seconds} s)`);
      console.log(readFileSync(result.log, "utf8"));
      console.log("::endgroup::");
    }
  };
  while (!existsSync(RESULTS)) {
    if (Date.now() > deadline) {
      // Print what finished, and the stalled command's output so far, so the run still shows every error it found.
      const progress = existsSync(PROGRESS) ? JSON.parse(readFileSync(PROGRESS, "utf8")) : { results: [] };
      printLogs(progress.results);
      const { lines } = summary(progress.results);
      for (const line of lines) console.log(line);
      for (const running of progress.running ?? []) {
        console.log(`::group::… ${running.command} (still running after ${Math.round((Date.now() - running.started) / 1000)} s)`);
        console.log(existsSync(running.log) ? readFileSync(running.log, "utf8") : "");
        console.log("::endgroup::");
        console.log(`::error title=${running.command}::still running after the ${minutes}-minute wait; its output so far is in the "${STEP}" step's log.`);
      }
      if (!progress.running?.length) {
        console.log(`::error::The commands started alongside the unit tests never began (no ${PROGRESS}).`);
      }
      process.exit(1);
    }
    await sleep(1000);
  }
  const results = JSON.parse(readFileSync(RESULTS, "utf8"));
  printLogs(results);
  const { lines, failed } = summary(results);
  for (const line of lines) console.log(line);
  process.exit(failed ? 1 : 0);
} else {
  throw new Error(`usage: ci-alongside.mjs start "<command>" ... | wait (got ${mode ?? "nothing"})`);
}
