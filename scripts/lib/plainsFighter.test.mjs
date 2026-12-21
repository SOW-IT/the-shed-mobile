import { describe, expect, test } from "vitest";
import { drinkIfHurt } from "./plainsFighter.mjs";

/** A page whose trace holds `me`; the keys pressed on it. */
const pageOf = (me) => {
  const pressed = [];
  return { pressed, evaluate: async () => me, keyboard: { press: async (key) => void pressed.push(key) } };
};

describe("drinkIfHurt", () => {
  test.each([
    ["hurt", { hp: 199, dead: false }, ["1"]],
    ["well enough", { hp: 200, dead: false }, []],
    ["fallen", { hp: 0, dead: true }, []],
    ["not on the map yet", null, []],
  ])("a fighter %s", async (_, me, keys) => {
    const page = pageOf(me);
    await drinkIfHurt(page, 200);
    expect(page.pressed).toEqual(keys);
  });
});
