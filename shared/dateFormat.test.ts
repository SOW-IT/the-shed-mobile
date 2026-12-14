import { describe, expect, test } from "vitest";
import { dateFormat } from "./dateFormat";

describe("dateFormat", () => {
  test("makes one formatter per locale and options, and keeps it", () => {
    const options = { day: "numeric", month: "long", timeZone: "UTC" } as const;
    const first = dateFormat(options);
    expect(dateFormat({ ...options })).toBe(first);
    expect(dateFormat(options, "en-US")).not.toBe(first);
    expect(dateFormat({ ...options, year: "numeric" })).not.toBe(first);
    expect(first.format(Date.UTC(2026, 10, 4))).toBe("4 November");
  });

  test("formats the same as a formatter made for the call", () => {
    const options = { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" } as const;
    for (const ms of [Date.UTC(2026, 0, 1, 3, 5), Date.UTC(2026, 6, 15, 22, 59)]) {
      expect(dateFormat(options).format(ms)).toBe(new Intl.DateTimeFormat("en-AU", options).format(ms));
    }
  });

  test("starts again when Intl.DateTimeFormat is swapped out", () => {
    const options = { year: "numeric", timeZone: "UTC" } as const;
    const kept = dateFormat(options);
    const Original = Intl.DateTimeFormat;
    const stand = { format: () => "stand-in" };
    // @ts-expect-error -- a stand-in for a runtime without time zones
    Intl.DateTimeFormat = function StandIn() {
      return stand;
    };
    try {
      expect(dateFormat(options).format(0)).toBe("stand-in");
    } finally {
      Intl.DateTimeFormat = Original;
    }
    expect(dateFormat(options)).not.toBe(kept);
    expect(dateFormat(options).format(0)).toBe("1970");
  });
});
