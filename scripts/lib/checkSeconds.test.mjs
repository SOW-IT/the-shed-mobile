import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { checkMedians, formatTable, median, replaceTable, shardError, tableEntries } from "./checkSeconds.mjs";
import { CHECK_SECONDS, USUAL_CHECK_SECONDS } from "./verifyCi.mjs";

const pass = (name, seconds) => ({ name, verdict: "pass", runs: [{ ok: true }], slowestSeconds: seconds });

describe("checkMedians", () => {
  test("the median of passing rows run once, for checks with three or more", () => {
    const reports = [
      { checks: [pass("hop", 190), pass("chase", 200)] },
      { checks: [pass("hop", 210), pass("chase", 220)] },
      { checks: [pass("hop", 200)] },
    ];
    expect(checkMedians(reports)).toEqual({ hop: 200 });
  });

  test("only the newest rows count: a check that got slower moves at once", () => {
    // Newest first: three slow runs today, then a week of fast ones.
    const reports = [...[180, 175, 170].map((s) => ({ checks: [pass("spot-on", s)] })), ...Array.from({ length: 10 }, () => ({ checks: [pass("spot-on", 60)] }))];
    expect(checkMedians(reports, { recent: 3 })).toEqual({ "spot-on": 175 });
    expect(checkMedians(reports)).toEqual({ "spot-on": 60 });
  });

  test("leaves out failures and a changed check's three runs", () => {
    const reports = [1, 2, 3].map(() => ({
      checks: [
        pass("hop", 100),
        { name: "hop", verdict: "fail", runs: [{ ok: false }], slowestSeconds: 300 },
        { name: "hop", verdict: "pass", runs: [{ ok: true }, { ok: true }, { ok: true }], slowestSeconds: 400 },
      ],
    }));
    expect(checkMedians(reports)).toEqual({ hop: 100 });
  });
});

test("median takes the upper middle of an even count", () => {
  expect(median([4, 1, 3, 2])).toBe(3);
});

test("tableEntries leaves out only checks close to the usual, slowest first", () => {
  expect(tableEntries({ a: 30, b: 34, c: 35, d: 25, e: 200 }, { usual: 30 })).toEqual([["e", 200], ["c", 35], ["d", 25]]);
});

describe("formatTable and replaceTable", () => {
  const block = formatTable([["chase", 216], ["plains-map-layouts", 180]], { measured: "a test" });

  test("writes the table as verifyCi.mjs keeps it", () => {
    expect(block).toBe('// Measured: a test.\nexport const CHECK_SECONDS = {\n  chase: 216, "plains-map-layouts": 180,\n};');
  });

  test("wraps lines under the width", () => {
    const many = formatTable(Array.from({ length: 40 }, (_, i) => [`plains-check-${i}`, 100 + i]), { measured: "x" });
    for (const line of many.split("\n")) expect(line.length).toBeLessThanOrEqual(120);
    expect(many.split("\n").length).toBeGreaterThan(5);
  });

  test("replaces the one table in verifyCi.mjs, and a second write replaces the first", () => {
    const source = readFileSync(new URL("./verifyCi.mjs", import.meta.url), "utf8");
    const once = replaceTable(source, block);
    expect(once).toContain(block);
    expect(once).not.toContain("plains-crystal-spider");
    expect(replaceTable(once, block)).toBe(once);
  });

  test("refuses a source with no table", () => {
    expect(() => replaceTable("const OTHER = {\n};", block)).toThrow(/found 0/);
  });
});

test("the table in verifyCi.mjs reads back as the one the module exports", () => {
  const source = readFileSync(new URL("./verifyCi.mjs", import.meta.url), "utf8");
  const written = formatTable(tableEntries(CHECK_SECONDS, { usual: USUAL_CHECK_SECONDS, off: 0 }), { measured: "x" });
  expect(Object.keys(CHECK_SECONDS).length).toBeGreaterThan(20);
  expect(replaceTable(source, written)).toContain(written);
});

test("shardError: how far each passing check shard's sum is from its checks' seconds", () => {
  const reports = [
    { checks: [pass("a", 100), pass("b", 50)], shards: [{ id: "checks-1", name: "checks: a, b", verdict: "pass" }, { id: "checks-x3-1", name: "checks ×3: a", verdict: "pass" }] },
    { checks: [pass("a", 120), pass("c", 30)], shards: [{ id: "checks-1", name: "checks: a, c", verdict: "pass" }] },
  ];
  // The table says a is 100 and the others the usual 30: 130 against 150 (20 off), then 130 against 150 (20 off).
  expect(shardError(reports, { a: 100 }, 30)).toBe(20);
  expect(shardError([], { a: 100 }, 30)).toBeNull();
});
