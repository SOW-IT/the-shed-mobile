// Fixed waits in the web checks may only go down. A check that sleeps for a
// set time passes on a fast run and fails on a slow one; one that waits for
// a state (a testID showing, waitForFunction, a response) gives the same
// verdict on both. scripts/verify/sleep-budget.json holds each check's count
// of page.waitForTimeout calls; a new check starts at 0. When you remove
// one, lower the budget to match, so it can't come back.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const CHECKS = new URL("../verify/checks/", import.meta.url);
const budget = JSON.parse(readFileSync(new URL("../verify/sleep-budget.json", import.meta.url), "utf8"));
const files = readdirSync(CHECKS).filter((name) => name.endsWith(".web.mjs")).sort();
const sleeps = (name) => (readFileSync(new URL(name, CHECKS), "utf8").match(/\.waitForTimeout\(/g) ?? []).length;

describe("fixed waits in web checks", () => {
  test.each(files)("%s has no more than its budget", (name) => {
    const count = sleeps(name);
    const allowed = budget[name] ?? 0;
    expect(count, `${name} has ${count} waitForTimeout calls and a budget of ${allowed}. Wait for a state instead (a testID, waitForFunction, a response).`).toBeLessThanOrEqual(allowed);
    expect(count, `${name} is down to ${count} waitForTimeout calls: lower its budget in scripts/verify/sleep-budget.json from ${allowed} to ${count}.`).toBe(allowed);
  });

  test("the budget names only checks that exist", () => {
    expect(Object.keys(budget).filter((name) => !files.includes(name))).toEqual([]);
  });
});
