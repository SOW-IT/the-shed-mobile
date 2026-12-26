import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { staffYearForDate, staffYearStartMs, sydneyCalendarYear } from "../shared/flow";
import { asUser, HOUR, MINUTE, newConvex, type T } from "../test/convexFixture";
import { api, internal } from "./_generated/api";
import { yearsNow } from "./staffYear";

const EMAIL = "grace@sow.org.au";
const ROLLOVER = staffYearStartMs(2027);
const NEW_YEAR = Date.UTC(2026, 11, 31, 13);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ROLLOVER - MINUTE);
});
afterEach(() => {
  vi.useRealTimers();
});

const rows = (t: T) => t.run((ctx) => ctx.db.query("currentYears").collect());
const keep = (t: T) => t.mutation(internal.staffYear.keepYears, {});
const me = (t: T) => asUser(t, EMAIL).query(api.directory.me, {});

const withProfile = async (year: number) => {
  const t = newConvex();
  await t.run((ctx) => ctx.db.insert("staffProfiles", { email: EMAIL, year, assignments: [{ role: "Staff", department: "Finance" }] }));
  return t;
};

describe("the current years", () => {
  test("are kept in one row, written only when a year changes", async () => {
    const t = newConvex();
    await keep(t);
    const [first] = await rows(t);
    expect(first).toMatchObject({ staffYear: 2026, calendarYear: 2026 });
    await keep(t);
    expect(await rows(t)).toEqual([first]);

    vi.setSystemTime(ROLLOVER + MINUTE);
    await keep(t);
    expect(await rows(t)).toEqual([{ ...first, staffYear: 2027 }]);

    vi.setSystemTime(NEW_YEAR + MINUTE);
    await keep(t);
    expect(await rows(t)).toEqual([{ ...first, staffYear: 2027, calendarYear: 2027 }]);
  });

  test("a query reads the row, and the clock only where there is none", async () => {
    const t = await withProfile(2026);
    expect((await me(t))?.year).toBe(2026);
    await keep(t);
    // The clock moves and the row hasn't yet: the query doesn't look at the clock.
    vi.setSystemTime(ROLLOVER + MINUTE);
    expect((await me(t))?.year).toBe(2026);
    await keep(t);
    expect((await me(t))?.year).toBe(2027);
  });

  test("signed out, last year's people stop being public at the rollover, before the row changes", async () => {
    const t = newConvex();
    await t.run(async (ctx) => {
      for (const [year, name] of [[2026, "Olive Old"], [2027, "Nina New"]] as const) {
        await ctx.db.insert("staffProfiles", { email: `${year}@sow.org.au`, year, name, assignments: [{ role: "Staff" }], searchText: `${name} Staff` });
      }
    });
    await keep(t);
    const seen = async () => {
      const chart = await t.query(api.directory.orgChart, {});
      const { results } = await t.query(api.orgSearch.searchAllYears, { query: "staff" });
      return { years: [chart.year, ...chart.availableYears], chart: chart.staff.map((p) => p.name), search: results.map((r) => r.name) };
    };
    expect(await seen()).toEqual({ years: [2026, 2026], chart: ["Olive Old"], search: ["Olive Old"] });
    vi.setSystemTime(ROLLOVER);
    expect((await rows(t))[0].staffYear).toBe(2026);
    expect(await seen()).toEqual({ years: [2027, 2027], chart: ["Nina New"], search: ["Nina New"] });
  });

  test("a mutation goes by the clock, whatever the row says", async () => {
    const t = newConvex();
    await keep(t);
    vi.setSystemTime(ROLLOVER);
    expect(await t.run((ctx) => yearsNow(ctx))).toEqual({ staffYear: 2027, calendarYear: 2026 });
  });

  test("last year's profile counts from 1 October to 31 December", async () => {
    const t = await withProfile(2026);
    vi.setSystemTime(ROLLOVER + MINUTE);
    await keep(t);
    expect((await me(t))?.profile).not.toBeNull();
    vi.setSystemTime(NEW_YEAR + MINUTE);
    await keep(t);
    expect((await me(t))?.profile).toBeNull();
  });

  test("the hourly job runs a minute after each year changes, whatever daylight saving does", async () => {
    const { default: crons } = await import("./crons");
    const { schedule } = crons.crons["keep the current years"];
    const minute = Number(/^(\d+) \* \* \* \*$/.exec(schedule.type === "cron" ? schedule.cron : "")?.[1]);
    const yearsAt = (ms: number) => `${staffYearForDate(new Date(ms))} ${sydneyCalendarYear(new Date(ms))}`;
    for (let year = 2026; year <= 2036; year++) {
      const changes: number[] = [];
      for (let hour = Date.UTC(year, 0, 1); hour < Date.UTC(year + 1, 0, 1); hour += HOUR) {
        if (yearsAt(hour) !== yearsAt(hour - 1)) changes.push(hour);
        // Never between two hours: the run at `minute` past sees it.
        expect(yearsAt(hour + minute * MINUTE)).toBe(yearsAt(hour));
      }
      expect(changes).toHaveLength(2);
    }
    expect(minute).toBe(1);
  });

  test("a chosen admin with only last year's profile stops seeing the next year once the row changes", async () => {
    const t = await withProfile(2026);
    await t.run((ctx) => ctx.db.insert("admins", { email: EMAIL, addedBy: EMAIL, addedAt: 0 }));
    await keep(t);
    const seesNext = async () => (await asUser(t, EMAIL).query(api.directory.orgChart, { year: 2027 }))?.year;
    expect(await seesNext()).toBe(2027);
    vi.setSystemTime(ROLLOVER + MINUTE);
    // By the clock this would be 2027 already: the row is what's read.
    expect(await asUser(t, EMAIL).query(api.directory.orgChart, {})).toMatchObject({ year: 2026 });
    expect(await seesNext()).toBe(2027);
    await keep(t);
    expect(await asUser(t, EMAIL).query(api.directory.orgChart, { year: 2028 })).toMatchObject({ year: 2027 });
  });
});
