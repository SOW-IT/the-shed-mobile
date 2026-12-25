import { describe, expect, test } from "vitest";
import { databaseBandwidthByDeployment, topFunctions, topFunctionsTable } from "./usageRows.mjs";

const row = (bandwidth, deployment, { name = "a:b", calls = "1", written = "0.0" } = {}) => {
  const cells = Array(15).fill("0.0");
  cells[1] = name;
  cells[3] = calls;
  cells[4] = written;
  cells[5] = bandwidth;
  cells[12] = deployment;
  return cells;
};

describe("databaseBandwidthByDeployment", () => {
  test("sums bandwidth per deployment from strings and numbers", () => {
    const totals = databaseBandwidthByDeployment([row("6.0E8", "prod"), row(4e8, "prod"), row("1.5E8", " dev ")]);
    expect(Object.fromEntries(totals)).toEqual({ prod: 1e9, dev: 1.5e8 });
  });

  test("counts what is written as well as what is read", () => {
    const totals = databaseBandwidthByDeployment([row("6.0E8", "prod", { written: "1.0E8" }), row("0", "prod", { written: 3e8 })]);
    expect(Object.fromEntries(totals)).toEqual({ prod: 1e9 });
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
    ["a blank count of bytes written", row("1", "prod", { written: "" })],
    ["a negative count of bytes written", row("1", "prod", { written: "-5" })],
    ["a blank deployment", row("1", "   ")],
    ["a missing deployment", row("1", undefined)],
    ["a number where the deployment should be", row("1", "0.0")],
    ["a row that is not a list", { bandwidth: 1 }],
  ])("refuses %s", (_label, bad) => {
    expect(() => databaseBandwidthByDeployment([row("1", "prod"), bad])).toThrow(/Usage row 1/);
  });
});

describe("topFunctions", () => {
  const rows = [
    row(1024 ** 2, "prod", { name: "small:one", calls: "4" }),
    row(3 * 1024 ** 2, "prod", { name: "roster:list", calls: "10" }),
    row(2 * 1024 ** 2, "prod", { name: "roster:list", calls: "6", written: 1024 ** 2 }),
    row(0, "prod", { name: "plains:save", calls: "8", written: 2 * 1024 ** 2 }),
    row(1024 ** 2, "dev", { name: "roster:list", calls: "" }),
  ];

  test("adds up each function on each deployment, reads and writes, most first", () => {
    expect(topFunctions(rows, 3)).toEqual([
      { deployment: "prod", name: "roster:list", calls: 16, read: 5 * 1024 ** 2, written: 1024 ** 2 },
      { deployment: "prod", name: "plains:save", calls: 8, read: 0, written: 2 * 1024 ** 2 },
      { deployment: "prod", name: "small:one", calls: 4, read: 1024 ** 2, written: 0 },
    ]);
  });

  test("as a table, with each one's share of the total and size of a call", () => {
    const [, , first, , , dev] = topFunctionsTable(topFunctions(rows, 5), 10 * 1024 ** 2);
    expect(first).toBe("| roster:list | prod | 16 | 5.0 | 1.0 | 60.0% | 384.0 |");
    expect(dev).toBe("| roster:list | dev | 0 | 1.0 | 0.0 | 10.0% | - |");
  });

  test("names can't start a line, a cell or a link of their own", () => {
    const [, , line] = topFunctionsTable(topFunctions([row(1, "prod", { name: "a|b\n::error::x <img> [y](z) `c`" })], 1), 1);
    expect(line).toMatch(/^\| a\?b\?::error::x \?img\? \?y\?\?z\? \?c\? \| prod \|/);
  });

  test("grievances count in the total but aren't listed", () => {
    const some = [row(5, "prod", { name: "grievances:list" }), row(1, "prod", { name: "home:view" })];
    expect(topFunctions(some, 5).map(({ name }) => name)).toEqual(["home:view"]);
    expect(databaseBandwidthByDeployment(some).get("prod")).toBe(6);
  });

  test("no usage is a table with no rows, not a division by nothing", () => {
    expect(topFunctionsTable(topFunctions([], 5), 0)).toHaveLength(2);
    expect(topFunctionsTable(topFunctions([row(0, "prod")], 5), 0)[2]).toContain("| - |");
  });
});
