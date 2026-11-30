import { describe, expect, test } from "vitest";
import { databaseBandwidthByDeployment, databaseIoFromCurrentUsage, deploymentFromDeployKey } from "./usageRows.mjs";

const row = (bandwidth, deployment) => {
  const cells = Array(15).fill("0.0");
  cells[5] = bandwidth;
  cells[12] = deployment;
  return cells;
};

describe("databaseBandwidthByDeployment", () => {
  test("sums bandwidth per deployment from strings and numbers", () => {
    const totals = databaseBandwidthByDeployment([row("6.0E8", "prod"), row(4e8, "prod"), row("1.5E8", " dev ")]);
    expect(Object.fromEntries(totals)).toEqual({ prod: 1e9, dev: 1.5e8 });
  });

  test("an empty response is no usage", () => {
    expect(databaseBandwidthByDeployment([]).size).toBe(0);
  });

  test.each([
    ["a blank bandwidth", row("", "prod")],
    ["a whitespace bandwidth", row("   ", "prod")],
    ["a non-numeric bandwidth", row("lots", "prod")],
    ["a negative bandwidth", row("-5", "prod")],
    ["an infinite bandwidth", row("Infinity", "prod")],
    ["a missing bandwidth", row(undefined, "prod")],
    ["a null bandwidth", row(null, "prod")],
    ["a blank deployment", row("1", "   ")],
    ["a missing deployment", row("1", undefined)],
    ["a row that is not a list", { bandwidth: 1 }],
  ])("refuses %s", (_label, bad) => {
    expect(() => databaseBandwidthByDeployment([row("1", "prod"), bad])).toThrow(/Usage row 1/);
  });
});

describe("deploymentFromDeployKey", () => {
  test.each([
    ["prod:happy-animal-123|abc", "happy-animal-123"],
    [" dev:successful-lynx-56|x|y ", "successful-lynx-56"],
    ["preview:team:proj|x", null],
    ["happy-animal-123", null],
    ["", null],
    [undefined, null],
  ])("%j → %j", (key, name) => {
    expect(deploymentFromDeployKey(key)).toBe(name);
  });
});

describe("databaseIoFromCurrentUsage", () => {
  const body = (usage, seedStatus = "complete", unit = "GB") => ({
    metrics: { functionCalls: { unit: "calls", usage: { current_day: 1, current_month: 9 } }, databaseIoGb: { unit, usage } },
    seedStatus,
  });

  test("reads this month's database I/O in bytes", () => {
    expect(databaseIoFromCurrentUsage(body({ current_day: 0.01, current_month: 0.5 }), 1000)).toEqual({
      bytes: 500,
      complete: true,
      seedStatus: "complete",
    });
  });

  test("says when the backfill hasn't finished", () => {
    expect(databaseIoFromCurrentUsage(body({ current_day: 0, current_month: 0 }, "partial")).complete).toBe(false);
  });

  test.each([
    ["no metrics", {}],
    ["no databaseIoGb", { metrics: {}, seedStatus: "complete" }],
    ["a different unit", body({ current_day: 0, current_month: 1 }, "complete", "calls")],
    ["a string month", body({ current_day: 0, current_month: "1" })],
    ["a negative month", body({ current_day: 0, current_month: -1 })],
    ["null", null],
  ])("refuses %s", (_label, bad) => {
    expect(() => databaseIoFromCurrentUsage(bad)).toThrow(/databaseIoGb/);
  });
});
