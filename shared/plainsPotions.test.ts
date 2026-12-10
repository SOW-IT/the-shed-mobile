import { describe, expect, test } from "vitest";
import { afterDrinking, packPrice, packsThatFit, POTION_CARRY_MAX, POTION_IDS, POTIONS, potionsOf, roomFor, slotPotionOf } from "./plainsPotions";

describe("the potions for sale", () => {
  test("red, greater and mega heal 30, 75 and 150 in packs of 10, 4 and 2 at 1 coin a pack; Elixir 250 in sixes for 5 coins and Grand elixir 400 in threes for 4 (Daniel, 9 Dec); blue isn't on sale", () => {
    expect(POTION_IDS).toEqual(["red-potion", "greater-potion", "mega-potion", "blue-potion", "elixir", "grand-elixir"]);
    expect(POTION_IDS.map((id) => [id, POTIONS[id].restores, POTIONS[id].amount, POTIONS[id].pack, packPrice(id), POTIONS[id].onSale])).toEqual([
      ["red-potion", "hp", 30, 10, 1, true],
      ["greater-potion", "hp", 75, 4, 1, true],
      ["mega-potion", "hp", 150, 2, 1, true],
      ["blue-potion", "mp", 30, 5, 1, false],
      ["elixir", "hp", 250, 6, 5, true],
      ["grand-elixir", "hp", 400, 3, 4, true],
    ]);
    expect(packPrice("elixir", 5)).toBe(25);
  });

  test("every HP potion gives 300 HP a coin (Daniel, 9 Dec: \"the elixirs can be 300hp for 1 coin\")", () => {
    for (const id of POTION_IDS.filter((potion) => POTIONS[potion].restores === "hp")) expect((POTIONS[id].amount * POTIONS[id].pack) / packPrice(id), id).toBe(300);
  });

  test("a pack of Elixirs or Grand elixirs fits a few times under the carry limit", () => {
    expect(packsThatFit({}, "elixir")).toBe(16);
    expect(packsThatFit({}, "grand-elixir")).toBe(33);
    expect(slotPotionOf("grand-elixir")).toBe("grand-elixir");
  });
});

describe("potions held", () => {
  test("only known potions, whole, at most 100", () => {
    expect(potionsOf({ "red-potion": 150, "blue-potion": 2.5, "gold-potion": 4 })).toEqual({ "red-potion": POTION_CARRY_MAX, "blue-potion": 2 });
    expect(POTION_CARRY_MAX).toBe(100);
    expect(potionsOf({ "red-potion": -3 })).toEqual({});
    expect(potionsOf(null)).toEqual({});
    expect(potionsOf({ "red-potion": "lots" })).toEqual({});
  });

  test("keeps greater and mega potions too", () => {
    expect(potionsOf({ "greater-potion": 4, "mega-potion": 2, "giant-potion": 1 })).toEqual({ "greater-potion": 4, "mega-potion": 2 });
  });

  test("room left before the carry limit, and how many of each kind's packs still fit", () => {
    expect(roomFor({}, "red-potion")).toBe(100);
    expect(roomFor({ "red-potion": 90 }, "red-potion")).toBe(10);
    expect(packsThatFit({}, "red-potion")).toBe(10);
    expect(packsThatFit({ "red-potion": 90 }, "red-potion")).toBe(1);
    expect(packsThatFit({ "red-potion": 91 }, "red-potion")).toBe(0);
    expect(packsThatFit({}, "greater-potion")).toBe(25);
    expect(packsThatFit({ "greater-potion": 96 }, "greater-potion")).toBe(1);
    expect(packsThatFit({ "greater-potion": 97 }, "greater-potion")).toBe(0);
    expect(packsThatFit({}, "mega-potion")).toBe(50);
    expect(packsThatFit({ "mega-potion": 98 }, "mega-potion")).toBe(1);
    expect(packsThatFit({ "mega-potion": 99 }, "mega-potion")).toBe(0);
  });

  test("each kind has its own limit", () => {
    expect(packsThatFit({ "red-potion": 100, "greater-potion": 100 }, "mega-potion")).toBe(50);
  });

  test("drinking takes from what you hold and never goes below none", () => {
    expect(afterDrinking({ "red-potion": 5 }, { "red-potion": 2 })).toEqual({ "red-potion": 3 });
    expect(afterDrinking({ "red-potion": 1 }, { "red-potion": 4 })).toEqual({});
    expect(afterDrinking({ "blue-potion": 2 }, {})).toEqual({ "blue-potion": 2 });
    expect(afterDrinking({ "red-potion": 5, "greater-potion": 4, "mega-potion": 2 }, { "greater-potion": 2, "mega-potion": 1 })).toEqual({ "red-potion": 5, "greater-potion": 2, "mega-potion": 1 });
  });
});

describe("the potion slot", () => {
  test("drinks the HP potion the player chose, red when they never chose", () => {
    expect(slotPotionOf(undefined)).toBe("red-potion");
    expect(slotPotionOf("greater-potion")).toBe("greater-potion");
    expect(slotPotionOf("mega-potion")).toBe("mega-potion");
  });

  test("never a blue potion or one this app doesn't know", () => {
    expect(slotPotionOf("blue-potion")).toBe("red-potion");
    expect(slotPotionOf("giant-potion")).toBe("red-potion");
    expect(slotPotionOf(7)).toBe("red-potion");
  });
});
