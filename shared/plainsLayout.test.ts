import { describe, expect, test } from "vitest";
import { addFighter, advance, arrivalSpot, BOSS_FIRST_MAX_MS, inBounds, lockOn, newField, newFighter, PLAINS, PLAINS_MAPS, steer, walkStep, type PlainsMap } from "./plains";
import { isBlocked } from "./plainsGround";

const T0 = 1_000_000;
const FAR = 99;

const fingerprint = (text: string) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, "0");
};

/**
 * Two minutes of the map's field from one seed, with two people in it: one walks the edges and corners by stick, one
 * hunts whatever is nearest by tap. Every fighter and monster's spot, heading and HP goes in four times a second, so a
 * spawn, a wander, a push, a lunge, a boss's move or a gate that moves by a hair changes it.
 */
const replay = (map: PlainsMap) => {
  const field = newField(map, T0, 20261213);
  const gates = PLAINS[map].portals;
  addFighter(field, newFighter("walker", { level: 50, exp: 0 }, arrivalSpot(map, gates[0].to), T0));
  addFighter(field, newFighter("hunter", { level: 50, exp: 0 }, arrivalSpot(map, gates.at(-1)?.to), T0, undefined, {}, [], "archer", [{ id: "doubleshot", level: 5 }]));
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

/** What each map did before it had a layout of its own (main at 2.17.108). A map's line goes when its shape changes. The Desert 2 and 3 were taken again for the vulture's 8,700 HP and the Sand Wyrm's 75,000 (a monster's HP is in the fingerprint): with the old HP they still gave f50f83d1 and 6000ead3. */
const BEFORE: Partial<Record<PlainsMap, string>> = {
  plains1: "78254fed",
  plains2: "976add48",
  plains3: "a217380d",
  forest1: "ea2964c5",
  forest2: "89a14e50",
  forest3: "9552f1cd",
  beach1: "b9d4706c",
  beach2: "4c0c869b",
  highlands1: "698c3a77",
  highlands2: "4862c3a7",
  highlands3: "7e5e3cf6",
  ruins1: "bfbe36d9",
  ruins2: "4e455519",
  ruins3: "d98c54ce",
  mountains1: "05b61e9a",
  mountains2: "976247b2",
  // Taken again for The Caverns 1's gate (its hunter arrives through the last gate); without the gate it still gives 67758058.
  mountains3: "1d559aa9",
  desert1: "169e348a",
  // Taken again for The Caverns 2's sinkhole (its hunter arrives through the last gate); without it it still gives 65fc7099.
  desert2: "b42dd069",
  desert3: "7bd6b429",
  outpost: "27b93f91",
};

describe("a map's own layout (docs/plains/plans/map-layouts.md)", () => {
  test.each(Object.entries(BEFORE) as [PlainsMap, string][])("%s plays as it did before maps had layouts: a seeded hunt, to the last decimal", (map, before) => {
    expect(replay(map)).toBe(before);
  });

  // The Caverns 3's corners are rock, and The Caverns 4's hollow's (docs/plains/plans/caverns/layouts.mjs): their own test below.
  const ROCK_CORNERED: readonly PlainsMap[] = ["caverns3", "caverns4"];
  test.each(PLAINS_MAPS.filter((map) => !ROCK_CORNERED.includes(map)))("%s: you can walk to its edges and no further", (map) => {
    const low = inBounds({ x: -FAR, z: -FAR }, map);
    const high = inBounds({ x: FAR, z: FAR }, map);
    const { minX, maxX, minZ, maxZ } = PLAINS[map].layout.edges;
    expect([low, high]).toEqual([{ x: minX, z: minZ }, { x: maxX, z: maxZ }]);
    if (PLAINS[map].layout.round === 0) expect([low, high]).toEqual([{ x: -11.4, z: -8 }, { x: 11.4, z: 9.3 }]);
    expect(walkStep(high, { x: 1, z: 1 }, 1, map)).toEqual(high);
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
});
