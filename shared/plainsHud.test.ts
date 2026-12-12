import { describe, expect, test } from "vitest";
import { assignSlot, cleanHud, HUD_SPOT_MAX, slotsAfterLearning, slotsFor } from "./plainsHud";
import type { Learned } from "./plainsSkills";

const learned: Learned = [{ id: "pierce", level: 2 }, { id: "dash", level: 1 }];
const spot = { right: 100, bottom: 40 };
const spots = { skills: [spot, spot, spot, spot], potion: spot };

describe("which skill each slot holds", () => {
  test("with nothing saved, the slots keep the order you learned in", () => {
    expect(slotsFor(learned, undefined)).toEqual(["pierce", "dash", null, null]);
    expect(slotsFor(learned, { spots })).toEqual(["pierce", "dash", null, null]);
    expect(slotsFor([], undefined)).toEqual([null, null, null, null]);
  });

  test("a saved assignment wins, keeps empty slots, and drops what you haven't learned or placed twice", () => {
    expect(slotsFor(learned, { slots: [null, "dash", "pierce"] })).toEqual([null, "dash", "pierce", null]);
    expect(slotsFor(learned, { slots: ["heavy", "dash", "dash", "fly", "pierce"] })).toEqual([null, "dash", null, null]);
    expect(slotsFor(learned, { slots: [] })).toEqual([null, null, null, null]);
  });

  test("placing a skill moves it, a filled slot swaps, and a slot can be emptied", () => {
    const slots = slotsFor(learned, undefined);
    expect(assignSlot(slots, 3, "pierce")).toEqual([null, "dash", null, "pierce"]);
    expect(assignSlot(slots, 1, "pierce")).toEqual(["dash", "pierce", null, null]);
    expect(assignSlot(slots, 2, "heavy")).toEqual(["pierce", "dash", "heavy", null]);
    expect(assignSlot(slots, 0, null)).toEqual([null, "dash", null, null]);
    expect(assignSlot(slots, 0, "pierce")).toEqual(slots);
    expect(assignSlot(slots, 4, "heavy")).toBe(slots);
  });

  test("a skill learned after a save goes into the first empty slot, unless it's already placed or none is free", () => {
    expect(slotsAfterLearning(undefined, "heavy")).toBeNull();
    expect(slotsAfterLearning({ slots: [null, "dash"] }, "heavy")).toEqual(["heavy", "dash", null, null]);
    expect(slotsAfterLearning({ slots: [null, "dash"] }, "dash")).toBeNull();
    expect(slotsAfterLearning({ slots: ["dash", "pierce", "dash", "pierce"] }, "heavy")).toBeNull();
  });
});

describe("cleaning a HUD before it's saved", () => {
  test("at most four slots, and only skills you've learned", () => {
    expect(cleanHud({ slots: [null, null, null, null, null] }, learned)).toBe("A HUD has at most 4 skill slots.");
    expect(cleanHud({ slots: ["heavy", "dash", "fly"] }, learned)).toEqual({ slots: [null, "dash", null, null] });
  });

  test("positions must be finite, four skill spots and the potion, and are clamped", () => {
    expect(cleanHud({ slots: [], spots: { skills: [spot, spot, spot], potion: spot } }, learned)).toBe("That HUD couldn't be saved. Open Edit HUD and try again.");
    expect(cleanHud({ slots: [], spots: { ...spots, potion: { right: Number.NaN, bottom: 0 } } }, learned)).toBe("That HUD couldn't be saved. Open Edit HUD and try again.");
    expect(cleanHud({ slots: [], spots: { ...spots, potion: { right: Infinity, bottom: 0 } } }, learned)).toBe("That HUD couldn't be saved. Open Edit HUD and try again.");
    const cleaned = cleanHud({ slots: ["dash"], spots: { skills: [{ right: -20, bottom: 99999 }, { right: 10.4, bottom: 20.6 }, spot, spot], potion: spot } }, learned);
    expect(cleaned).toEqual({ slots: ["dash", null, null, null], spots: { skills: [{ right: 0, bottom: HUD_SPOT_MAX }, { right: 10, bottom: 21 }, spot, spot], potion: spot } });
  });

  test("the attack button's spot is optional, as layouts saved before it moved have none, and is checked and clamped like the rest", () => {
    expect(cleanHud({ slots: [], spots }, learned)).toEqual({ slots: [null, null, null, null], spots });
    expect(cleanHud({ slots: [], spots: { ...spots, attack: { right: Number.NaN, bottom: 0 } } }, learned)).toBe("That HUD couldn't be saved. Open Edit HUD and try again.");
    expect(cleanHud({ slots: [], spots: { ...spots, attack: { right: 40.4, bottom: -3 } } }, learned)).toEqual({ slots: [null, null, null, null], spots: { ...spots, attack: { right: 40, bottom: 0 } } });
  });
});
