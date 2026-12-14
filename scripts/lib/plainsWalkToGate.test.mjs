import { describe, expect, test } from "vitest";
import { keysToward, nextStop, plainsGround } from "./plainsWalkToGate.mjs";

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
