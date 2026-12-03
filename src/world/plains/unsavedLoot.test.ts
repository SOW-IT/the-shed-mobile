import { describe, expect, test } from "vitest";
import type { FieldEvent } from "../../../shared/plains";
import { lootAfter, lootSaved, NO_LOOT, withLoot } from "./unsavedLoot";

const events: FieldEvent[] = [
  { kind: "spoil", item: "green-snail-shell", to: "me", x: 0, z: 0 },
  { kind: "spoil", item: "green-snail-shell", to: "other", x: 0, z: 0 },
  { kind: "gear", item: "bronze-sword", to: "me", x: 0, z: 0 },
  { kind: "spoil", item: "green-snail-shell", to: "me", x: 0, z: 0 },
];

describe("drops not saved yet", () => {
  test("counts only what dropped to you", () => {
    expect(lootAfter(NO_LOOT, events, "me")).toEqual({ spoils: { "green-snail-shell": 2 }, gear: { "bronze-sword": 1 } });
  });

  test("a saved batch takes its own drops off and leaves later ones", () => {
    const loot = lootAfter(NO_LOOT, events, "me");
    expect(lootSaved(loot, { batchSpoils: { "green-snail-shell": 1 }, batchGear: { "bronze-sword": 1 } })).toEqual({ spoils: { "green-snail-shell": 1 }, gear: {} });
  });

  test("a room that sends no batch contents leaves the tally alone", () => {
    const loot = lootAfter(NO_LOOT, events, "me");
    expect(lootSaved(loot, {})).toEqual(loot);
  });

  test("the Bag shows saved and unsaved together", () => {
    expect(withLoot({ "bronze-sword": 1 }, { "bronze-sword": 1, "iron-mail": 1 })).toEqual({ "bronze-sword": 2, "iron-mail": 1 });
    expect(withLoot(undefined, {})).toEqual({});
  });
});
