// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { warehouseMessage } from "./chatMessages.mjs";
import { NEVER_EMPTY, SHRINKABLE_TABLES, compareWarehouse } from "./warehouseChecks.mjs";

const BASE = { users: 103, staffProfiles: 908, events: 301, attendance: 5120, attendanceMembers: 2400, requests: 377 };
const VIEWS = [{ name: "attendance_by_week" }];
const check = (counts, previousCounts) =>
  compareWarehouse({
    counts,
    previousCounts,
    views: new Set(["attendance_by_week"]),
    reportViews: VIEWS,
    dataset: "convex_production",
    warehouse: "convex_warehouse",
  });

describe("compareWarehouse", () => {
  test("appErrors being cleared is a note, not a problem (runs of 22 and 29 Nov)", () => {
    for (const after of [77, 43, 0]) {
      const { problems, notes } = check({ ...BASE, appErrors: after }, { ...BASE, appErrors: 151 });
      expect(problems).toEqual([]);
      expect(notes).toEqual([expect.objectContaining({ table: "appErrors", text: expect.stringContaining(`from 151 to ${after} rows`) })]);
    }
  });

  test("a big drop in a table that holds people's data still fails", () => {
    const { problems, notes } = check({ ...BASE, attendance: 2004, gameScores: 3, coinLedger: 10 }, { ...BASE, gameScores: 22, coinLedger: 50 });
    expect(problems.map((p) => p.table)).toEqual(["attendance", "gameScores", "coinLedger"]);
    expect(notes).toEqual([]);
  });

  test("a small drop under the ratio passes quietly", () => {
    expect(check({ ...BASE, attendance: 5000 }, BASE)).toEqual({ problems: [], notes: [] });
  });

  test("a guarded table that's gone is a problem; a shrinkable one that's gone is a note", () => {
    const { problems, notes } = check(BASE, { ...BASE, rosterSlots: 4, worldPresence: 3 });
    expect(problems.map((p) => p.table)).toEqual(["rosterSlots"]);
    expect(notes.map((n) => n.table)).toEqual(["worldPresence"]);
  });

  test("never-empty tables and report views are still checked", () => {
    const { users: _users, ...withoutUsers } = BASE;
    const { problems } = compareWarehouse({
      counts: { ...withoutUsers, requests: 0 },
      previousCounts: null,
      views: new Set(),
      reportViews: VIEWS,
      dataset: "convex_production",
      warehouse: "convex_warehouse",
    });
    expect(problems.map((p) => p.text)).toEqual([
      "table users is missing from convex_production",
      "table requests has no rows",
      "report view attendance_by_week is missing from convex_warehouse",
    ]);
  });
});

describe("the allowed-to-shrink list", () => {
  const schema = readFileSync(new URL("../../convex/schema.ts", import.meta.url), "utf8");

  test.each(Object.keys(SHRINKABLE_TABLES))("%s is a table in convex/schema.ts", (table) => {
    expect(schema).toMatch(new RegExp(`^  ${table}: defineTable\\(`, "m"));
  });

  test("never lists a table that must not shrink", () => {
    const guarded = [...NEVER_EMPTY, "devotionals", "gameScores", "coinLedger", "worldWallets", "attendanceAuditLog", "calendarAuditLog"];
    expect(Object.keys(SHRINKABLE_TABLES).filter((table) => guarded.includes(table))).toEqual([]);
  });
});

describe("warehouseMessage", () => {
  const card = (post) => post.message.cardsV2[0].card;
  const widgets = (post) => JSON.stringify(card(post).sections);

  test("says backup OK and names the table that shrank", () => {
    const post = warehouseMessage({ problems: [], notes: [{ table: "appErrors", text: "table appErrors fell from 151 to 43 rows" }], dataset: "convex_production" });
    expect(post.message.fallbackText).toContain("Backup OK");
    expect(post.message.fallbackText).not.toContain("needs a look");
    expect(widgets(post)).toContain("appErrors");
  });

  test("says the warehouse check needs a look and names the table", () => {
    const post = warehouseMessage({ problems: [{ table: "attendance", text: "table attendance fell from 5120 to 2004 rows" }], dataset: "convex_production" });
    expect(post.message.fallbackText).toContain("Backup OK, warehouse check needs a look: check attendance");
  });
});
