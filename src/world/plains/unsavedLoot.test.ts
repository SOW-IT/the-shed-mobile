import { describe, expect, test } from "vitest";
import type { FieldEvent } from "../../../shared/plains";
import { bagShown, lootAfter, lootSaved, NO_LOOT, withLoot } from "./unsavedLoot";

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

describe("the HUD's Bag count", () => {
  const spoil = (to: string): FieldEvent => ({ kind: "spoil", item: "green-snail-shell", to, x: 0, z: 0 });
  const helmet: FieldEvent = { kind: "gear", item: "bronze-helmet", to: "me", x: 0, z: 0 };

  test("goes up the moment a spoil or a piece of gear drops to you, before any save", () => {
    const loot = lootAfter(NO_LOOT, [spoil("me"), spoil("other"), helmet], "me");
    expect(bagShown(3, NO_LOOT)).toBe(3);
    expect(bagShown(3, loot)).toBe(5);
  });

  test("a pickup then its batch save counts once", () => {
    const picked = lootAfter(NO_LOOT, [spoil("me"), helmet], "me");
    expect(bagShown(3, picked)).toBe(5);
    const saved = lootSaved(picked, { batchSpoils: { "green-snail-shell": 1 }, batchGear: { "bronze-helmet": 1 } });
    expect(bagShown(5, saved)).toBe(5);
  });

  test("a drop after the batch left stays counted when that batch saves", () => {
    const sent = lootAfter(NO_LOOT, [spoil("me")], "me");
    const later = lootAfter(sent, [spoil("me")], "me");
    expect(bagShown(3, later)).toBe(5);
    expect(bagShown(4, lootSaved(later, { batchSpoils: { "green-snail-shell": 1 } }))).toBe(5);
  });

  test("a refused save takes its drops back off", () => {
    const picked = lootAfter(NO_LOOT, [spoil("me")], "me");
    expect(bagShown(3, lootSaved(picked, { batchSpoils: { "green-snail-shell": 1 } }))).toBe(3);
  });

  test("a save of an earlier visit adds to the saved count without touching this visit's drops", () => {
    const picked = lootAfter(NO_LOOT, [spoil("me")], "me");
    expect(bagShown(6, lootSaved(picked, { batchSpoils: {}, batchGear: {} }))).toBe(7);
  });
});
