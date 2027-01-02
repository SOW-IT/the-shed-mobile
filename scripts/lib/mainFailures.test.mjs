import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { brokenScreens, failedChecks } from "./mainFailures.mjs";

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "main-failures-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const shard = (name, results) => {
  mkdirSync(join(dir, name, "sweep"), { recursive: true });
  if (results) writeFileSync(join(dir, name, "sweep/results.json"), JSON.stringify(results));
};

test("names each broken screen of every shard in one line, and a shard that never finished", () => {
  shard("web-sweep-1", [{ role: "staff", route: "/world", bad: true, errors: ["not ready after 15s: it still shows a spinner"] }, { role: "out", route: "/", bad: false }]);
  shard("web-sweep-2", null);
  expect(brokenScreens(dir)).toEqual(["staff /world: not ready after 15s: it still shows a spinner", "web-sweep-2: it stopped before it finished its screens"]);
  expect(brokenScreens(join(dir, "none"))).toEqual([]);
});

test("names each failed check with why, and not one that passed on its second try", () => {
  const run = (ok, why = null, more = {}) => ({ ok, seconds: 1, why, ...more });
  const report = {
    shards: [{ id: "checks-1", verdict: "fail" }, { id: "checks-2", verdict: "missing" }],
    checks: [
      { name: "hop", verdict: "pass", runs: [run(true)], quarantine: null },
      { name: "plains-metro", verdict: "fail", runs: [run(false, "first"), run(false, "✘ felled\n by a train", { secondTry: true })], quarantine: null },
      { name: "plains-flyers", verdict: "flaky", runs: [run(false, "too near"), run(true, null, { secondTry: true })], quarantine: null },
    ],
  };
  expect(failedChecks(report)).toEqual(["plains-metro: ✘ felled by a train", "checks-2: it left no report"]);
  expect(failedChecks(null)).toEqual([]);
});
