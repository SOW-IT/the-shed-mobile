import { describe, expect, test } from "vitest";
import { blinkEnd, inBounds, newField, newFighter, addFighter, advance, PLAINS, pushEnd, STEP_MS, walkStep } from "./plains";
import { DUNGEON_GATHER_MS, dungeonArrival, otherRooms } from "./plainsDungeon";
import { canWalk, isBlocked } from "./plainsGround";
import type { MapBox, Spot } from "./plainsLayout";
import { DUNGEON_PLACES, type DungeonPlace } from "./world";

const START = 100_000;
const EVERY = 0.07;
const FURTHEST_LEAP = 9;
const WAYS = Array.from({ length: 32 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 16), z: Math.sin((i * Math.PI) / 16) }));
const AREAS: Record<DungeonPlace, readonly number[]> = { temple: [130, 130, 130, 442], cellar: [117, 117, 260], quarry: [140, 140, 169, 433] };

const roomsOf = (dungeon: DungeonPlace) => {
  const { dungeon: ground } = PLAINS[dungeon];
  if (!ground) throw new Error(`${dungeon} has no ground`);
  return { ground, rooms: [...ground.chambers, ground.hall] };
};
const isIn = (box: MapBox, { x, z }: Spot) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
const spotsIn = (box: MapBox, every: number) => {
  const spots: Spot[] = [];
  for (let x = box.minX + every / 2; x < box.maxX; x += every) for (let z = box.minZ + every / 2; z < box.maxZ; z += every) spots.push({ x, z });
  return spots;
};
const openIn = (dungeon: DungeonPlace, box: MapBox, every: number) => spotsIn(box, every).filter((spot) => !isBlocked(PLAINS[dungeon].layout, spot));

describe.each(DUNGEON_PLACES)("the rooms of %s", (dungeon) => {
  const { ground, rooms } = roomsOf(dungeon);
  const { layout } = PLAINS[dungeon];

  test("all open ground is in one room's box, and in no other's", () => {
    const astray = openIn(dungeon, layout.edges, EVERY).filter((spot) => rooms.filter(({ box }) => isIn(box, spot)).length !== 1);
    expect(astray).toEqual([]);
  });

  test("each has the ground it had before, within an eighth", () => {
    for (const [i, { box }] of rooms.entries()) {
      const share = (openIn(dungeon, box, 0.1).length * 0.01) / AREAS[dungeon][i];
      expect(share, `room ${i}`).toBeGreaterThan(0.875);
      expect(share, `room ${i}`).toBeLessThan(1.125);
    }
  });

  test("everyone in a party of four arrives on open ground, and can walk all of the room but no way into another", () => {
    for (const [i, { box, arrive }] of rooms.entries()) {
      for (let n = 0; n < 4; n++) expect(isBlocked(layout, dungeonArrival({ chamber: i }, ground, n)), `room ${i}`).toBe(false);
      for (const spot of openIn(dungeon, box, 1.1)) expect(canWalk(layout, arrive, spot), JSON.stringify(spot)).toBe(true);
      for (const other of rooms) if (other.box !== box) expect(canWalk(layout, arrive, other.arrive)).toBe(false);
    }
  });

  test("no push, charge, leap or blink gets out of a room, from anywhere in it", { tags: ["simulation"] }, () => {
    for (const { box } of rooms)
      for (const from of openIn(dungeon, box, 0.9))
        for (const way of WAYS) {
          const push = { ...way, left: FURTHEST_LEAP, speed: 1, wait: 0 };
          expect(isIn(box, pushEnd(from, push, dungeon)), JSON.stringify({ from, way })).toBe(true);
          expect(isIn(box, blinkEnd(from, push, dungeon)), JSON.stringify({ from, way })).toBe(true);
        }
  });

  test("walking at a wall for ten seconds keeps you in your room, in the room's steps and a phone's", () => {
    for (const { box, arrive } of rooms)
      for (const way of WAYS)
        for (const step of [0.016, 0.05]) {
          let at = arrive;
          for (let t = 0; t < 10; t += step) at = walkStep(at, way, step, dungeon) ?? at;
          expect(isIn(box, at), JSON.stringify({ way, step })).toBe(true);
        }
  });

  test("its first wave comes on open ground in the first room, not all along its walls", () => {
    const { box } = rooms[0];
    for (let seed = 1; seed <= 40; seed++) {
      const field = newField(dungeon, START, seed, { id: "run", level: 50, size: 4 });
      addFighter(field, newFighter("p0", { level: 50, exp: 0 }, inBounds(rooms[0].arrive, dungeon), START));
      while (field.monsters.length === 0 && field.now < START + 2 * DUNGEON_GATHER_MS) advance(field, field.now + STEP_MS);
      expect(field.monsters).toHaveLength(6);
      for (const m of field.monsters) expect(isIn(box, m)).toBe(true);
      const byWall = field.monsters.filter((m) => WAYS.some((way) => isBlocked(layout, { x: m.x + way.x * 0.5, z: m.z + way.z * 0.5 })));
      expect(byWall).toEqual([]);
    }
  });

  test("what hides the other rooms leaves your own open ground in sight, and all of theirs out of it", () => {
    for (const [i, { box }] of rooms.entries()) {
      const hidden = otherRooms({ chamber: i }, ground);
      for (const spot of openIn(dungeon, box, 0.5)) expect(hidden.some((dark) => isIn(dark, spot))).toBe(false);
      for (const other of rooms) if (other.box !== box) for (const spot of openIn(dungeon, other.box, 0.5)) expect(hidden.some((dark) => isIn(dark, spot))).toBe(true);
    }
    expect(otherRooms({ chamber: -1 }, ground)).toEqual(otherRooms({ chamber: 0 }, ground));
  });
});
