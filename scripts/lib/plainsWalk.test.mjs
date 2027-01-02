import { describe, expect, test } from "vitest";
import { PLAINS, PLAINS_MAPS, treesOf } from "../../shared/plains";
import { arrowKeys, CELL, GATE_CLEAR, headFor, pathTo, quietSpot, standable, towardGate } from "./plainsWalk.mjs";

/** A map's ground as usePlainsRoom.ts hands it to window.plainsTrace. */
const groundOf = (map) => ({ edges: PLAINS[map].layout.edges, blocks: PLAINS[map].layout.blocks, trees: treesOf(map), gates: PLAINS[map].portals, crystals: PLAINS[map].cave?.crystals ?? [] });
const spotsOf = (ground, every = 1.5) => {
  const spots = [];
  for (let x = ground.edges.minX + 1; x < ground.edges.maxX; x += every) for (let z = ground.edges.minZ + 1; z < ground.edges.maxZ; z += every) spots.push({ x, z });
  return spots;
};
/** Each leg of the way is over open ground, sampled every quarter cell, and none goes in toward a gate. */
const walkable = (ground, way) =>
  way.slice(1).every((to, i) => {
    const from = way[i];
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    for (let t = 0; t <= length; t += CELL / 4) if (!standable(ground, from.x + ((to.x - from.x) * t) / (length || 1), from.z + ((to.z - from.z) * t) / (length || 1))) return i === 0 && t === 0;
    return !towardGate(ground, from, to);
  });

describe("where a check's fighter waits", () => {
  const { lamps, drains, tracks, portals } = PLAINS.metro2;
  const ground = { ...groundOf("metro2"), lamps, drains, tracks };
  const MOTH_LOOP = 2;
  const MOTH_TOUCH = 1;

  test.each(drains.slice(0, 1).concat(PLAINS.metro2.start))("in The Metro 2 from %o, is off every moth's loop, grate, rail and gate, on the same side of the rails, with a way there", (from) => {
    const spot = quietSpot(ground, from);
    const off = (other) => Math.hypot(other.x - spot.x, other.z - spot.z);
    expect(Math.min(...lamps.map(off))).toBeGreaterThan(MOTH_LOOP + MOTH_TOUCH);
    expect(Math.min(...drains.map(off))).toBeGreaterThan(3);
    expect(Math.min(...portals.map(off))).toBeGreaterThan(GATE_CLEAR);
    expect(spot.z < tracks[0].minZ).toBe(from.z < tracks[0].minZ);
    expect(pathTo(ground, from, spot, { near: 0.45 })).not.toBeNull();
  });

  test("is nowhere when every spot is by a lamp", () => {
    const edges = { minX: 0, maxX: 6, minZ: 0, maxZ: 6 };
    expect(quietSpot({ edges, lamps: [{ x: 3, z: 3 }] }, { x: 1, z: 1 })).toBeNull();
  });
});

describe("a check's walk across a Plains map", () => {
  test("goes round the pine between the Warrior and the eagle where plains-flyers stalled on #925", () => {
    const ground = groundOf("mountains2");
    const from = { x: 3.7, z: 4.6 };
    const eagle = { x: 9.4, z: 5.0 };
    const way = pathTo(ground, from, eagle, { near: 1.2 });
    expect(way).not.toBeNull();
    const end = way[way.length - 1];
    expect(Math.hypot(end.x - eagle.x, end.z - eagle.z)).toBeLessThanOrEqual(1.2);
    expect(walkable(ground, way)).toBe(true);
  });

  // One test a map: all in one took half its time limit on a usual CI runner, and all of it on a slow one (#1050).
  test.each(PLAINS_MAPS)("on %s, finds a way over open ground from where you come in to any open spot, and never toward a gate", (map) => {
    const ground = groundOf(map);
    const start = PLAINS[map].start;
    let found = 0;
    for (const to of spotsOf(ground)) {
      if (!standable(ground, to.x, to.z) || (ground.gates ?? []).some((gate) => Math.hypot(to.x - gate.x, to.z - gate.z) < GATE_CLEAR + 1)) continue;
      const way = pathTo(ground, start, to, { near: 1.2 });
      if (way === null) continue;
      found++;
      expect(walkable(ground, way), `${map}: from the start to ${to.x}, ${to.z}`).toBe(true);
      expect(Math.hypot(way[way.length - 1].x - to.x, way[way.length - 1].z - to.z)).toBeLessThanOrEqual(1.2);
    }
    expect(found, map).toBeGreaterThan(0);
  });

  test.each(PLAINS_MAPS.filter((map) => PLAINS[map].layout.blocks.length > 0 && !PLAINS[map].dungeon))("on %s, goes round a wall where the straight line crosses one", (map) => {
    const ground = groundOf(map);
    const start = PLAINS[map].start;
    let rounded = 0;
    for (const to of spotsOf(ground, 2)) {
      if (!standable(ground, to.x, to.z)) continue;
      const length = Math.hypot(to.x - start.x, to.z - start.z);
      let straight = true;
      for (let t = 0; t <= length && straight; t += CELL / 4) straight = standable(ground, start.x + ((to.x - start.x) * t) / length, start.z + ((to.z - start.z) * t) / length);
      if (straight) continue;
      const way = pathTo(ground, start, to, { near: 1.2 });
      if (way === null) continue;
      rounded++;
      expect(walkable(ground, way), `round to ${to.x}, ${to.z}`).toBe(true);
    }
    expect(rounded).toBeGreaterThan(0);
  });

  test("walks out from a gate you stand beside, and never back in", () => {
    const ground = groundOf("plains1");
    const gate = ground.gates.find((g) => g.to === "garden");
    const beside = { x: gate.x + 1, z: gate.z - 0.5 };
    const way = pathTo(ground, beside, { x: 0, z: 0 }, { near: 1.2 });
    expect(way).not.toBeNull();
    for (let i = 1; i < way.length; i++) expect(towardGate(ground, way[i - 1], way[i])).toBe(false);
  });

  test("steps off a wall it was pushed flat against, where plains-beach stood still on #1065", () => {
    const ground = groundOf("forest1");
    const gate = ground.gates.find((g) => g.to === "beach1");
    const against = { x: -4.85, z: 6.5 };
    expect(standable(ground, against.x, against.z)).toBe(false);
    const way = pathTo(ground, against, gate, { near: GATE_CLEAR + 0.5 });
    expect(way).not.toBeNull();
    const clear = way.findIndex((spot) => standable(ground, spot.x, spot.z));
    expect(Math.hypot(way[clear].x - against.x, way[clear].z - against.z)).toBeLessThanOrEqual(1.5);
    // Never into the wall, and clear of it from then on.
    expect(way.every((spot) => standable(ground, spot.x, spot.z, 0))).toBe(true);
    expect(walkable(ground, way.slice(clear))).toBe(true);
  });

  test("keeps within reach and out of the too-close ring when asked", () => {
    const ground = groundOf("plains1");
    const monster = { x: 2, z: 1 };
    const way = pathTo(ground, { x: -8, z: 5 }, monster, { near: 4, far: 2 });
    const off = Math.hypot(way[way.length - 1].x - monster.x, way[way.length - 1].z - monster.z);
    expect(off).toBeLessThanOrEqual(4);
    expect(off).toBeGreaterThanOrEqual(2);
  });

  test("has no way to a spot walled in on every side", () => {
    const ground = { edges: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 }, blocks: [{ shape: "box", minX: -1, maxX: 1, minZ: -1, maxZ: 1 }] };
    expect(pathTo(ground, { x: -4, z: -4 }, { x: 0, z: 0 }, { near: 0.3 })).toBeNull();
  });

  test("heads for the furthest spot ahead it can reach in a straight line", () => {
    const ground = { edges: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 } };
    const way = pathTo(ground, { x: -4, z: 0.25 }, { x: 4, z: 0.25 }, { near: 0.3 });
    expect(headFor(ground, way).x).toBeGreaterThan(-1.5);
  });

  test("turns a heading into the arrow keys that walk it", () => {
    expect(arrowKeys(1, 0, true)).toEqual(["ArrowRight"]);
    expect(arrowKeys(0, -1, true)).toEqual(["ArrowUp"]);
    expect(arrowKeys(0, -1, false)).toEqual(["ArrowDown"]);
    expect(arrowKeys(-1, 1, true)).toEqual(["ArrowLeft", "ArrowDown"]);
    expect(arrowKeys(1, 0.1, true)).toEqual(["ArrowRight"]);
    expect(arrowKeys(0, 0, true)).toEqual([]);
  });
});
