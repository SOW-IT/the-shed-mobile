import { describe, expect, test } from "vitest";
import { moveOwn, startOwn } from "../src/world/plains/predict";
import { addFighter, advance, newField, newFighter, PLAINS, PLAINS_MAPS, plantGrows, STEP_MS, STREAM_PACE, streamStep, walkStep, type PlainsMap } from "./plains";
import { isBlocked } from "./plainsGround";
import type { SeenFighter } from "./plainsRoom";
import { WALK_SPEED } from "./world";

const STREAMED = PLAINS_MAPS.filter((map) => PLAINS[map].streams);
const midOf = (map: PlainsMap, n = 0) => {
  const stream = PLAINS[map].streams?.[n];
  if (!stream) throw new Error(`${map} has no stream ${n}`);
  return { x: (stream.minX + stream.maxX) / 2, z: stream.minZ + 1 };
};

describe("streams (The Terraces)", () => {
  test("only The Terraces 1 to 3 have them, and none reaches a gate, a signpost or where you arrive", () => {
    expect(STREAMED).toEqual(["terraces1", "terraces2", "terraces3"]);
    for (const map of STREAMED) {
      const { streams = [], portals, signpost, start } = PLAINS[map];
      for (const stream of streams) for (const spot of [...portals, start, ...(signpost ? [signpost] : [])]) expect(spot.x < stream.minX - 1 || spot.x > stream.maxX + 1, map).toBe(true);
    }
  });

  test("no tuft or flower grows in one, drawn live or baked into the ground", () => {
    for (const map of STREAMED)
      for (const stream of PLAINS[map].streams ?? []) {
        const middle = { x: (stream.minX + stream.maxX) / 2, z: stream.maxZ - 1 };
        expect(plantGrows(map, middle), map).toBe(false);
        expect(plantGrows(map, { ...middle, x: stream.minX - 1 }), map).toBe(true);
      }
    expect(plantGrows("terraces1", { x: PLAINS.terraces1.layout.edges.minX + 1, z: 0.5 })).toBe(false);
  });

  test("one carries you downhill, and dry ground doesn't", () => {
    const at = midOf("terraces1");
    const carried = streamStep("terraces1", at, 1);
    expect(carried.x).toBeCloseTo(at.x);
    expect(carried.z).toBeCloseTo(at.z + STREAM_PACE);
    expect(streamStep("terraces1", PLAINS.terraces1.start, 1)).toEqual(PLAINS.terraces1.start);
    expect(streamStep("plains1", { x: 0, z: 0 }, 1)).toEqual({ x: 0, z: 0 });
  });

  test("you can walk up it, slowly", () => {
    const at = midOf("terraces2");
    const from = { x: at.x, z: at.z + 4 };
    const walked = walkStep(from, { x: 0, z: -1 }, 0.1, "terraces2");
    if (!walked) throw new Error("didn't walk");
    expect(streamStep("terraces2", walked, 0.1).z).toBeCloseTo(from.z - 0.1 * (WALK_SPEED - STREAM_PACE));
  });

  test("it never puts anyone in a wall or off the map, however long they stand in it", () => {
    for (const map of STREAMED)
      for (const n of (PLAINS[map].streams ?? []).keys()) {
        let at = midOf(map, n);
        for (let i = 0; i < 600; i++) {
          at = streamStep(map, at, 0.05);
          expect(isBlocked(PLAINS[map].layout, at), map).toBe(false);
        }
        expect(at.z, map).toBeLessThanOrEqual(PLAINS[map].layout.edges.maxZ);
      }
  });

  test("the room's own tick carries a fighter downstream, exactly as far as their phone does", () => {
    for (const map of ["terraces1", "terraces2", "terraces3"] as const) {
      const at = midOf(map);
      const field = newField(map, 1000, 7);
      addFighter(field, newFighter("me", { level: 40, exp: 0 }, at, 1000));
      field.monsters = [];
      let own = startOwn({ ...at, heading: 0 } as SeenFighter, 1000);
      for (let now = 1000 + STEP_MS; now <= 2000; now += STEP_MS) {
        advance(field, now);
        own = moveOwn(own, { map, stick: null, walkTo: null, swinging: false }, now);
      }
      expect(field.fighters.me.z - at.z, map).toBeCloseTo(STREAM_PACE, 6);
      expect({ x: field.fighters.me.x, z: field.fighters.me.z }, map).toEqual({ x: own.x, z: own.z });
    }
  });

  test("your phone drifts exactly as the room does", () => {
    const at = midOf("terraces3");
    const server = { ...at, heading: 0 } as SeenFighter;
    const own = moveOwn(startOwn(server, 1000), { map: "terraces3", stick: null, walkTo: null, swinging: false }, 1050);
    expect({ x: own.x, z: own.z }).toEqual(streamStep("terraces3", at, 0.05));
    expect(own.walking).toBe(false);
    const held = moveOwn(startOwn(server, 1000), { map: "terraces3", stick: null, walkTo: null, swinging: false, held: true }, 1050);
    expect({ x: held.x, z: held.z }).toEqual(at);
  });
});
