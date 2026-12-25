import { describe, expect, test, vi } from "vitest";
import { keysToward, nextStop, plainsGround, upIsMinusZ, walkToGate, wayThroughAll } from "./plainsWalkToGate.mjs";

const { runnerImport } = await import("vite");
const { moveTo, PLAINS } = (await runnerImport(new URL("../../shared/plains.ts", import.meta.url).pathname, { configFile: false, logLevel: "silent" })).module;
/** How far one step goes: about a walk's 150 ms, through the room's own `moveTo`, which slides along blocks. */
const STEP = 0.6;

/** Walks by the helper's keys as the room moves a fighter, a step at a time; the steps it took, or null. */
const walk = (ground, map, to, from, steps = 600) => {
  const gate = PLAINS[map].portals.find((portal) => portal.to === to);
  let me = from;
  for (let step = 0; step < steps; step++) {
    if (Math.hypot(me.x - gate.x, me.z - gate.z) < 0.6) return step;
    const keys = keysToward(me, nextStop(ground, map, to, me));
    const dx = (keys.includes("ArrowRight") ? 1 : 0) - (keys.includes("ArrowLeft") ? 1 : 0);
    const dz = (keys.includes("ArrowDown") ? 1 : 0) - (keys.includes("ArrowUp") ? 1 : 0);
    const len = Math.hypot(dx, dz) || 1;
    me = moveTo(me, { x: me.x + (dx / len) * STEP, z: me.z + (dz / len) * STEP }, map);
  }
  return null;
};

test("walkToGate drinks when hurt, and only under the HP it is given (plains-terraces fell on the way, #1141's CI)", async () => {
  const drinks = async (hp, options) => {
    const pressed = [];
    let looks = 0;
    const page = {
      keyboard: { down: async () => {}, up: async () => {}, press: async (key) => pressed.push(key) },
      evaluate: async () => ({ ...PLAINS.ruins2.start, hp }),
      waitForTimeout: async () => {},
      getByTestId: (id) => ({ count: async () => (id === "plains-me" ? 1 : id === "there" ? Number(++looks > 1) : 0) }),
    };
    expect(await walkToGate(page, "ruins2", "ruins3", "there", options)).toBe(true);
    return pressed;
  };
  expect(await drinks(399, { drinkBelow: 400 })).toEqual(["1"]);
  expect(await drinks(400, { drinkBelow: 400 })).toEqual([]);
  expect(await drinks(1)).toEqual([]);
});

describe("walkToGate's way round (docs/plains/plans/map-layouts.md, the shared walkToGate helper)", () => {
  test("the keys point at the next stop, up being toward the fence", () => {
    expect(keysToward({ x: 0, z: 0 }, { x: 2, z: -2 })).toEqual(["ArrowRight", "ArrowUp"]);
    expect(keysToward({ x: 0, z: 0 }, { x: -0.2, z: 3 })).toEqual(["ArrowDown"]);
    expect(keysToward({ x: 0, z: 0 }, { x: 0.1, z: -0.1 })).toEqual([]);
  });

  test("from The Ruins 2's start round its crossed wall to its Outpost gate, where a straight walk stops on the wall", async () => {
    const ground = await plainsGround();
    const { start } = PLAINS.ruins2;
    expect(walk(ground, "ruins2", "outpost", start)).not.toBeNull();
    // Straight at the gate, as the minimap walk did, it stands against the wall for good.
    const gate = PLAINS.ruins2.portals.find((portal) => portal.to === "outpost");
    const straight = { PLAINS: ground.PLAINS, wayRound: () => gate };
    expect(walk(straight, "ruins2", "outpost", start)).toBeNull();
  });

  test.each([
    ["ruins1", "ruins2"],
    ["ruins1", "highlands2"],
    ["ruins2", "ruins3"],
    ["ruins2", "ruins1"],
    ["ruins3", "ruins2"],
    ["forest1", "beach1"],
    ["forest2", "forest3"],
    ["forest3", "highlands1"],
  ])("from %s's start to its gate to %s", async (map, to) => {
    const ground = await plainsGround();
    expect(walk(ground, map, to, PLAINS[map].start)).not.toBeNull();
  });
});

/** A page whose fighter has just left the map: `arrives` says whether the place beyond ever shows. */
const leftPage = (arrives) => {
  let there = false;
  return {
    keyboard: { down: async () => {}, up: async () => {} },
    getByTestId: (id) => ({
      count: async () => (id === "world-title" && there ? 1 : 0),
      waitFor: async () => {
        if (!arrives) throw new Error("timed out");
        there = true;
      },
    }),
  };
};

describe("walkToGate, once the fighter is off the map", () => {
  test("waits for the place beyond to fade in", async () => {
    expect(await walkToGate(leftPage(true), "plains1", "garden", "world-title")).toBe(true);
  });

  test("says so when it never shows: the fighter went somewhere else", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    expect(await walkToGate(leftPage(false), "plains1", "garden", "world-title")).toBe(false);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("walkToGate: off plains1"));
    log.mockRestore();
  });
});

/** A page whose fighter moves `perKey[key]` in z for each poll a key is held: 0 is a wall in that way. */
const fakePage = (perKey) => {
  let z = 0;
  const held = new Set();
  return {
    evaluate: async () => z,
    waitForTimeout: async () => {
      for (const key of held) z += perKey[key] ?? 0;
    },
    keyboard: { down: async (key) => held.add(key), up: async (key) => held.delete(key) },
  };
};

describe("upIsMinusZ, which way ArrowUp walks", () => {
  test("a step up tells", async () => {
    expect(await upIsMinusZ(fakePage({ ArrowUp: -0.1, ArrowDown: 0.1 }), null, { pollMs: 1 })).toBe(true);
    expect(await upIsMinusZ(fakePage({ ArrowUp: 0.1, ArrowDown: -0.1 }), null, { pollMs: 1 })).toBe(false);
  });

  test("with a wall above, a step down tells, the other way round", async () => {
    expect(await upIsMinusZ(fakePage({ ArrowUp: 0, ArrowDown: 0.1 }), null, { pollMs: 1 })).toBe(true);
    expect(await upIsMinusZ(fakePage({ ArrowUp: 0, ArrowDown: -0.1 }), null, { pollMs: 1 })).toBe(false);
  });

  test("walled in both ways, it says so", async () => {
    await expect(upIsMinusZ(fakePage({}), null, { pollMs: 1 })).rejects.toThrow("couldn't step up or down");
  });
});

describe("wayThroughAll", () => {
  const maps = ["a", "b", "c", "d"];
  test.each([
    ["the bottom", 0, "abcd"],
    ["the second", 1, "babcd"],
    ["the third", 2, "cbabcd"],
    ["the top", 3, "dcba"],
  ])("from %s it stands in every map, gate to gate", (_, first, way) => {
    expect(wayThroughAll(maps, first).join("")).toBe(way);
  });
});
