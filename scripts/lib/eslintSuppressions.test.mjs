// eslint-suppressions.json lists the hits of a lint rule that were in the code
// before the rule (docs/agent-retro.md). ESLint fails a file with more hits
// than its entry, and fails when an entry is no longer needed (`npx eslint .
// --prune-suppressions` removes it). This test stops the file growing another
// way: `--suppress-all` or `--suppress-rule` would hide new hits. Only these
// rules may be listed, and each total may only go down.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const CEILING = {
  "@typescript-eslint/no-non-null-assertion": 1786,
  "@typescript-eslint/no-unsafe-argument": 35,
  "@typescript-eslint/no-unsafe-assignment": 144,
  "@typescript-eslint/no-unsafe-call": 6,
  "@typescript-eslint/no-unsafe-member-access": 50,
  "@typescript-eslint/no-unsafe-return": 20,
};
// no-unsafe-* hits are listed for test files only: app, shared and Convex
// code had theirs fixed.
const TEST_FILES_ONLY = /^@typescript-eslint\/no-unsafe-/;
const isTestFile = (path) => /\.test\.tsx?$/.test(path) || path.startsWith("test/");

const suppressions = JSON.parse(readFileSync(new URL("../../eslint-suppressions.json", import.meta.url), "utf8"));
const entries = Object.entries(suppressions).flatMap(([path, rules]) =>
  Object.entries(rules).map(([rule, { count }]) => ({ path, rule, count })),
);

describe("eslint-suppressions.json", () => {
  test("lists only the rules it started with", () => {
    expect([...new Set(entries.map((e) => e.rule))].filter((rule) => !(rule in CEILING))).toEqual([]);
  });

  test("lists no-unsafe-* hits in test files only", () => {
    expect(entries.filter((e) => TEST_FILES_ONLY.test(e.rule) && !isTestFile(e.path)).map((e) => `${e.path} ${e.rule}`)).toEqual([]);
  });

  test.each(Object.entries(CEILING))("%s only goes down", (rule, ceiling) => {
    const total = entries.filter((e) => e.rule === rule).reduce((sum, e) => sum + e.count, 0);
    expect(total, `${rule} has ${total} suppressed hits, more than the ${ceiling} it had. Fix the new ones instead of suppressing them.`).toBeLessThanOrEqual(ceiling);
    expect(total, `${rule} is down to ${total}: lower its ceiling in scripts/lib/eslintSuppressions.test.mjs from ${ceiling} to ${total}.`).toBe(ceiling);
  });
});
