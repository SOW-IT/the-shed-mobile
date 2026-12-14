import { describe, expect, test } from "vitest";
import { sydneyDateTime, sydneyDay, sydneyTime } from "./sydneyTime";

const zone = "Australia/Sydney";
// What these said before they kept their formatters.
const before = {
  day: (ms: number) => new Date(ms).toLocaleDateString("en-AU", { timeZone: zone, day: "numeric", month: "short", year: "numeric" }),
  dateTime: (ms: number) =>
    new Date(ms)
      .toLocaleString("en-AU", { timeZone: zone, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
      .replace(/[  ]/g, " "),
  time: (ms: number) =>
    new Date(ms).toLocaleTimeString("en-AU", { timeZone: zone, hour: "numeric", minute: "2-digit" }).replace(/[  ]/g, " "),
};

describe("sydneyTime", () => {
  const times = [
    Date.UTC(2026, 0, 1, 0, 0),
    Date.UTC(2026, 3, 4, 15, 59), // the hour daylight saving ends
    Date.UTC(2026, 9, 3, 16, 1), // and the hour it starts
    Date.UTC(2026, 11, 14, 13, 30),
  ];

  test("says the same as toLocaleString did", () => {
    for (const ms of times) {
      expect(sydneyDay(ms)).toBe(before.day(ms));
      expect(sydneyDateTime(ms)).toBe(before.dateTime(ms));
      expect(sydneyTime(ms)).toBe(before.time(ms));
    }
    expect(sydneyDateTime(Date.UTC(2026, 11, 14, 13, 30))).toBe("15 Dec 2026, 12:30 am");
  });

  test("a time that isn't one reads Invalid Date, as before, instead of throwing", () => {
    for (const ms of [Number.NaN, Infinity, 9e15]) {
      expect(sydneyDay(ms)).toBe("Invalid Date");
      expect(sydneyDateTime(ms)).toBe("Invalid Date");
      expect(sydneyTime(ms)).toBe("Invalid Date");
    }
  });
});
