import { describe, expect, test } from "vitest";
import { damageNumber } from "./damageNumber";

describe("a damage number over a hit", () => {
  test("in full up to 9,999, with a comma from 1,000", () => {
    expect([1, 12, 999, 1000, 9690, 9999].map(damageNumber)).toEqual(["1", "12", "999", "1,000", "9,690", "9,999"]);
  });

  test("from 10,000 in thousands with one decimal, and none from 100K", () => {
    expect([10_000, 12_449, 12_450, 99_949, 100_000, 640_499, 999_499].map(damageNumber)).toEqual(["10.0K", "12.4K", "12.5K", "99.9K", "100K", "640K", "999K"]);
  });

  test("from 1M in millions, with one decimal", () => {
    expect([1_000_000, 1_249_999, 15_004_762].map(damageNumber)).toEqual(["1.0M", "1.2M", "15.0M"]);
  });

  test("a number that rounds up to the next step takes that step's form", () => {
    expect(damageNumber(99_960)).toBe("100K");
    expect(damageNumber(999_600)).toBe("1.0M");
  });
});
