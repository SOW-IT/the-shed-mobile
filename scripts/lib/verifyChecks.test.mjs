import { describe, expect, test } from "vitest";
import { runChecks } from "./verifyChecks.mjs";

const checks = ["a", "b", "c"].map((name) => ({ name, file: `${name}.yaml` }));

describe("runChecks", () => {
  test("lists every check that passed", async () => {
    await expect(runChecks(checks, async () => null)).resolves.toEqual(["a", "b", "c"]);
  });

  test("runs the checks after a failing one, and names every failure", async () => {
    const ran = [];
    const error = await runChecks(checks, async ({ name }) => {
      ran.push(name);
      return name === "c" ? null : `${name} broke`;
    }).catch((e) => e);
    expect(ran).toEqual(["a", "b", "c"]);
    expect(error.message).toBe("checks passed: c; 2 of 3 checks failed: a, b\na: a broke\nb: b broke");
  });

  test("says so when every check failed", async () => {
    await expect(runChecks(checks.slice(0, 1), async () => "timed out")).rejects.toThrow(/^1 of 1 checks failed: a\na: timed out$/);
  });

  test("no checks pass with nothing to report", async () => {
    await expect(runChecks([], async () => "unused")).resolves.toEqual([]);
  });
});
