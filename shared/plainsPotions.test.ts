import { describe, expect, test } from "vitest";
import { afterDrinking, packsThatFit, POTION_CARRY_MAX, potionsOf, roomFor } from "./plainsPotions";

describe("potions held", () => {
  test("only known potions, whole, at most 100", () => {
    expect(potionsOf({ "red-potion": 150, "blue-potion": 2.5, "gold-potion": 4 })).toEqual({ "red-potion": POTION_CARRY_MAX, "blue-potion": 2 });
    expect(POTION_CARRY_MAX).toBe(100);
    expect(potionsOf({ "red-potion": -3 })).toEqual({});
    expect(potionsOf(null)).toEqual({});
    expect(potionsOf({ "red-potion": "lots" })).toEqual({});
  });

  test("room left before the carry limit, and how many packs of 5 still fit", () => {
    expect(roomFor({}, "red-potion")).toBe(100);
    expect(roomFor({ "red-potion": 90 }, "red-potion")).toBe(10);
    expect(packsThatFit({}, "red-potion")).toBe(20);
    expect(packsThatFit({ "red-potion": 93 }, "red-potion")).toBe(1);
    expect(packsThatFit({ "red-potion": 97 }, "red-potion")).toBe(0);
  });

  test("drinking takes from what you hold and never goes below none", () => {
    expect(afterDrinking({ "red-potion": 5 }, { "red-potion": 2 })).toEqual({ "red-potion": 3 });
    expect(afterDrinking({ "red-potion": 1 }, { "red-potion": 4 })).toEqual({});
    expect(afterDrinking({ "blue-potion": 2 }, {})).toEqual({ "blue-potion": 2 });
  });
});
