import { describe, expect, test, vi } from "vitest";
import { drinkIfHurt, monsterInView } from "./plainsFighter.mjs";
import { plainsGround } from "./plainsWalkToGate.mjs";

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

describe("monsterInView", () => {
  /** A page where no monster is drawn until the wait for one, which `comes` or doesn't, and time runs out letting go of the keys. */
  const pageWhere = (comes, held) => {
    const drawn = { or: () => drawn, first: () => drawn, count: async () => 0, waitFor: async () => (comes ? undefined : Promise.reject(new Error("timeout"))) };
    const late = Date.now() + 60_000;
    return {
      getByTestId: () => drawn,
      evaluate: async () => ({ me: { x: 0, z: 0 }, monsters: [{ x: 5, z: 0 }] }),
      keyboard: {
        down: async (key) => void held.add(key),
        up: async (key) => {
          held.delete(key);
          vi.setSystemTime(late);
        },
      },
    };
  };

  test.each([
    ["one that comes into view on the last step counts", true],
    ["none by the end is false", false],
  ])("%s, with no key left down", async (_, comes) => {
    await plainsGround();
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const held = new Set();
      expect(await monsterInView(pageWhere(comes, held), "plains1", { waitMs: 1000 })).toBe(comes);
      expect([...held]).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});
