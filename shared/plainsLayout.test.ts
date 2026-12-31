import { describe, expect, test } from "vitest";
import { addFighter, advance, areaOf, arrivalSpot, BOSS_FIRST_MAX_MS, GATE_SPOTS, inBounds, isBossKind, lockOn, newField, newFighter, PLAINS, PLAINS_MAPS, steer, walkStep, type MonsterKind, type PlainsMap } from "./plains";
import { isBlocked } from "./plainsGround";

const T0 = 1_000_000;
const FAR = 99;

const fingerprint = (text: string) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, "0");
};

/**
 * Two minutes of the map's field from one seed, with four people in it: one walks the edges and corners by stick, one
 * hunts whatever is nearest by tap, and two stand where they came in, so the map holds what it did before 23 Dec 2026
 * (fewer than four people have had fewer monsters since). Every fighter and monster's spot, heading and HP goes in four times a second, so a
 * spawn, a wander, a push, a lunge, a boss's move or a gate that moves by a hair changes it.
 */
const replay = (map: PlainsMap) => {
  const field = newField(map, T0, 20261213);
  // The hunt as it was before mini bosses came: they have their own tests (shared/plainsMinis.test.ts).
  field.miniAt = null;
  const gates = PLAINS[map].portals;
  addFighter(field, newFighter("walker", { level: 50, exp: 0 }, arrivalSpot(map, gates[0].to), T0));
  addFighter(field, newFighter("hunter", { level: 50, exp: 0 }, arrivalSpot(map, gates.at(-1)?.to), T0, undefined, {}, [], "archer", [{ id: "doubleshot", level: 5 }]));
  for (const id of ["third", "fourth"]) addFighter(field, newFighter(id, { level: 50, exp: 0 }, arrivalSpot(map, gates[0].to), T0));
  const seen: string[] = [];
  const steps = (120_000 + BOSS_FIRST_MAX_MS) / 250;
  for (let i = 0; i < steps; i++) {
    const turn = Math.floor(i / 14) * 2.2;
    steer(field, "walker", { stick: { x: Math.sin(turn), z: Math.cos(turn) }, attack: i % 9 === 0 });
    const hunter = field.fighters.hunter;
    const near = [...field.monsters].sort((a, b) => Math.hypot(a.x - hunter.x, a.z - hunter.z) - Math.hypot(b.x - hunter.x, b.z - hunter.z))[0];
    if (near && i % 4 === 0) {
      lockOn(field, "hunter", near.id);
      steer(field, "hunter", { walkTo: { x: near.x, z: near.z }, attack: i % 8 === 0 });
    }
    const events = advance(field, field.now + 250);
    const spots = [...Object.values(field.fighters), ...field.monsters].map((t) => [t.x, t.z, t.heading, t.hp].map((n) => n.toFixed(6)).join());
    seen.push(`${spots.join(";")}|${events.map((e) => e.kind).join()}`);
  }
  return fingerprint(seen.join("\n"));
};

/** What each map did before it had a layout of its own (main at 2.17.108; four people's since 23 Dec 2026, read on main at 2.17.231, where two people's was still 2.17.108's). A map's line goes when its shape changes: with The Desert redrawn, only The Plains 1, which keeps its shape, is left. */
const BEFORE: Partial<Record<PlainsMap, string>> = {
  plains1: "fd98e038",
};
const MONSTERS_THEN: Partial<Record<PlainsMap, MonsterKind[]>> = { plains1: ["green-snail"] };

describe("a map's own layout (docs/plains/plans/map-layouts.md)", () => {
  test.each(Object.entries(BEFORE) as [PlainsMap, string][])("%s plays as it did before maps had layouts: a seeded hunt, to the last decimal, with the monsters it had then", (map, before) => {
    const listed = PLAINS[map].monsters;
    PLAINS[map].monsters = MONSTERS_THEN[map] ?? listed;
    try {
      expect(replay(map)).toBe(before);
    } finally {
      PLAINS[map].monsters = listed;
    }
  });

  // The Caverns 3's corners are rock, and The Caverns 4's hollow's (docs/plains/plans/caverns/layouts.mjs), and cliffs
  // fill The Highlands 1's top left and bottom right and all four of The Highlands 2's, and The Lantern Camp's are
  // rock, and mesas cut off The Desert 3's: their own test below.
  const ROCK_CORNERED: readonly PlainsMap[] = ["caverns3", "caverns4", "highlands1", "highlands2", "cavecamp", "desert3", "metro1", "metro2", "cloudtop", "cloudtop2", "cloudtop3"];
  test.each(PLAINS_MAPS.filter((map) => !ROCK_CORNERED.includes(map)))("%s: you can walk to its edges and no further", (map) => {
    const { edges, blocks } = PLAINS[map].layout;
    const low = inBounds({ x: -FAR, z: -FAR }, map);
    const high = inBounds({ x: FAR, z: FAR }, map);
    expect(low).toEqual({ x: edges.minX, z: edges.minZ });
    // A corner a block fills (The Plains 3's hedge banks) puts you on the block's nearest open side instead.
    if (blocks.length === 0) expect(high).toEqual({ x: edges.maxX, z: edges.maxZ });
    else expect([high.x <= edges.maxX, high.z <= edges.maxZ, isBlocked(PLAINS[map].layout, high)]).toEqual([true, true, false]);
    if (PLAINS[map].layout.round === 0) expect([low, high]).toEqual([{ x: -11.4, z: -8 }, { x: 11.4, z: 9.3 }]);
    expect(walkStep(high, { x: 1, z: 1 }, 1, map)).toEqual(high);
  });

  // CodeRabbit on #945: an oval's rim is open ground, so a pool that only touched the bottom edge let you walk along
  // the edge behind it; and the way out of an oval was away from its middle, past the edge for a pool running over
  // it. The edge under the pool is water, and a walk east along the edge, or pressing into it, stops at the pool or
  // goes round its top: it never passes below the pool's middle.
  test.each([{ x: 1, z: 0 }, { x: 1, z: 0.3 }])("The Beach 1's rock pool closes the bottom edge: walking %o along it never passes behind the pool", (dir) => {
    const { layout } = PLAINS.beach1;
    const [pool] = layout.blocks;
    if (pool.shape !== "oval") throw new Error("The Beach 1's first block is its rock pool");
    expect(isBlocked(layout, { x: pool.x, z: layout.edges.maxZ })).toBe(true);
    let at = { x: pool.x - 6, z: layout.edges.maxZ };
    const behind: { x: number; z: number }[] = [];
    for (let i = 0; i < 80; i++) {
      const next = walkStep(at, dir, 0.25, "beach1");
      if (!next) throw new Error(`no step from ${JSON.stringify(at)}`);
      at = next;
      if (Math.abs(at.x - pool.x) < pool.rx / 2 && at.z > pool.z) behind.push(at);
      expect(isBlocked(layout, at)).toBe(false);
      expect(at.z).toBeLessThanOrEqual(layout.edges.maxZ);
    }
    expect(behind).toEqual([]);
  });

  test.each(ROCK_CORNERED)("%s: its corners are rock, so a walk to a far corner stops on the open ground beside it, inside the edges", (map) => {
    const { minX, maxX, minZ, maxZ } = PLAINS[map].layout.edges;
    for (const corner of [{ x: -FAR, z: -FAR }, { x: FAR, z: FAR }, { x: -FAR, z: FAR }, { x: FAR, z: -FAR }]) {
      const at = inBounds(corner, map);
      expect(at.x).toBeGreaterThanOrEqual(minX);
      expect(at.x).toBeLessThanOrEqual(maxX);
      expect(at.z).toBeGreaterThanOrEqual(minZ);
      expect(at.z).toBeLessThanOrEqual(maxZ);
      expect(isBlocked(PLAINS[map].layout, at), JSON.stringify(corner)).toBe(false);
      expect(Math.min(Math.abs(at.x - minX), Math.abs(at.x - maxX), Math.abs(at.z - minZ), Math.abs(at.z - maxZ)), JSON.stringify(corner)).toBeCloseTo(0, 6);
    }
  });

  // The first maps redrawn: the Caverns had their own shape from the start, so had no old spots and keep their own pace.
  const CHANGED = PLAINS_MAPS.filter((map) => PLAINS[map].layout.round > 0 && PLAINS[map].cave === undefined && PLAINS[map].monsters.length > 0);
  /** Every spot a changed map's gates, start and signpost had on the first layout, and where each gate set you down. */
  const OLD_SPOTS = [...GATE_SPOTS, ...GATE_SPOTS.map((g) => ({ x: g.x - (g.x / Math.hypot(g.x, g.z)) * 1.7, z: g.z - (g.z / Math.hypot(g.x, g.z)) * 1.7 })), { x: -9.4, z: 6.4 }, { x: -7.6, z: 5 }];

  test.each(CHANGED)("%s: a spot from the map's old shape (where a dropped phone stood, kept 30 seconds) comes back on open ground", (map) => {
    const { layout } = PLAINS[map];
    for (const old of OLD_SPOTS) {
      const me = inBounds(old, map);
      const { edges } = layout;
      expect([me.x >= edges.minX && me.x <= edges.maxX && me.z >= edges.minZ && me.z <= edges.maxZ, isBlocked(layout, me)], `${old.x}, ${old.z}`).toEqual([true, false]);
    }
  });

  /**
   * How far you stand from the nearest monster, on average, the moment a room fills: over a grid of open spots and 20
   * seeds. For two people by default, who get what one did until 23 Dec 2026 (8 on the first layout). A map of another size or with blocks has as many monsters to its ground (`monsterCount`),
   * so this holds the hunting pace the pacing tests assume (plainsPace.test.ts).
   */
  const meanNearest = (map: PlainsMap, people = 2, seeds = 20) => {
    const { layout } = PLAINS[map];
    const { edges } = layout;
    const probes: { x: number; z: number }[] = [];
    for (let x = edges.minX + 0.5; x < edges.maxX; x += 1) for (let z = edges.minZ + 0.5; z < edges.maxZ; z += 1) if (!isBlocked(layout, { x, z })) probes.push({ x, z });
    let sum = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const field = newField(map, T0, seed);
      const [low, high] = PLAINS[map].recommended;
      for (let i = 0; i < people; i++) addFighter(field, newFighter(`p${i}`, { level: i % 2 === 0 ? low : (high ?? low), exp: 0 }, arrivalSpot(map, PLAINS[map].portals[0].to), T0));
      const monsters = field.monsters.filter((m) => !isBossKind(m.kind));
      for (const p of probes) sum += Math.min(...monsters.map((m) => Math.hypot(m.x - p.x, m.z - p.z)));
    }
    return sum / (probes.length * seeds);
  };

  // The Outpost has no monsters: the rule is for hunting maps. The Mountains 2 is held to its own first shape instead.
  const PACKED: readonly PlainsMap[] = ["mountains2"];
  test.each(CHANGED.filter((map) => PLAINS[map].monsters.length > 0 && !PACKED.includes(map)))("%s: a monster is as near you as in The Plains 1, within 15% (the plan's spacing rule)", (map) => {
    const ratio = meanNearest(map) / meanNearest("plains1");
    expect(ratio).toBeGreaterThan(0.85);
    expect(ratio).toBeLessThan(1.15);
  });
  const firstMapAloneBeforeItsGuest = () => {
    const { monsters, guests } = PLAINS.plains1;
    PLAINS.plains1.monsters = monsters.filter((kind) => !guests?.includes(kind));
    PLAINS.plains1.guests = undefined;
    try {
      return meanNearest("plains1", 1);
    } finally {
      Object.assign(PLAINS.plains1, { monsters, guests });
    }
  };
  // One person gets 4 to 8 monsters, so rounding to a whole one moves the distance more: The Beach 1's 4.4 is 4.
  test.each(CHANGED.filter((map) => !PACKED.includes(map)))("%s: alone, a monster is as near you as in The Plains 1 before its blue snail, within 30%", (map) => {
    const ratio = meanNearest(map, 1) / firstMapAloneBeforeItsGuest();
    expect(ratio).toBeGreaterThan(0.7);
    expect(ratio).toBeLessThan(1.3);
  });
  // Not the plan's rule (Fable on #955): its wolves spawn in packs, so its nearest monster was already further off than in
  // The Plains 1 before it was redrawn. 1.28 is that figure, measured with this test's meanNearest on its first shape
  // (main at 2053ba91, before #955); the redraw keeps it within 15%, with `crowd` 1.1.
  test("mountains2: a monster is as near you as on its first shape, within 15% (wolf packs; not the plan's rule)", () => {
    const seeds = 200;
    const ratio = meanNearest("mountains2", 2, seeds) / meanNearest("plains1", 2, seeds) / 1.28;
    expect(ratio).toBeGreaterThan(0.85);
    expect(ratio).toBeLessThan(1.15);
    expect(ratio).toBeLessThan(1.15);
  });
});

test("a map's area is its name without its number", () => {
  expect((["terraces1", "terraces4", "mountains2", "outpost"] as const).map(areaOf)).toEqual(["terraces", "terraces", "mountains", "outpost"]);
});
