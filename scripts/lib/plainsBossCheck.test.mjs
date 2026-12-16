import { describe, expect, test } from "vitest";
import { PLAINS, edgesOf } from "../../shared/plains";
import { BOSS_KEEPS, holdBox, wayAway } from "./plainsBossCheck.mjs";

const keptMaps = Object.entries(PLAINS)
  .filter(([, map]) => map.boss?.keep)
  .map(([name, map]) => [name, map.boss.keep]);

test("every boss that keeps to its ground has it in the boss checks", () => {
  expect(keptMaps.length).toBeGreaterThan(0);
  expect(Object.fromEntries(keptMaps), "scripts/lib/plainsBossCheck.mjs BOSS_KEEPS no longer matches PLAINS[map].boss.keep in shared/plains.ts: change both").toEqual(BOSS_KEEPS);
});

describe("wayAway", () => {
  const box = holdBox(edgesOf("mountains3"), BOSS_KEEPS.mountains3);
  const off = (me, way, boss) => Math.hypot(me.x + way.dx * 0.5 - boss.x, me.z + way.dz * 0.5 - boss.z);

  test("in the open it steps straight away from the boss", () => {
    const me = { x: 4, z: 1 };
    const boss = { x: 6, z: 1 };
    expect(wayAway(me, boss, box, [])).toEqual({ dx: -1, dz: 0 });
  });

  test("with its ground's edge behind it, it steps along the edge, never off it", () => {
    // The Great Yeti's ground ends at x = -4: straight away from a boss to the east would leave it.
    const me = { x: box.minX + 0.1, z: 1 };
    const boss = { x: me.x + 3, z: 1 };
    const way = wayAway(me, boss, box, []);
    expect(way).not.toBeNull();
    expect(me.x + way.dx * 0.5).toBeGreaterThanOrEqual(box.minX);
    expect(off(me, way, boss)).toBeGreaterThan(3);
  });

  test("against the fence, it slides along it", () => {
    const me = { x: 5, z: box.minZ + 0.1 };
    const boss = { x: 5, z: me.z + 3 };
    const way = wayAway(me, boss, box, []);
    expect(way.dz).toBeGreaterThanOrEqual(0);
    expect(Math.abs(way.dx)).toBeGreaterThan(0);
  });

  test("it never steps toward a gate", () => {
    const me = { x: 4, z: 1 };
    const boss = { x: 6, z: 1 };
    // A gate just past the straight way back: it goes round, by the diagonal clear of it.
    const gate = { x: 3.5, z: -1.1 };
    const way = wayAway(me, boss, box, [gate]);
    expect(way).not.toBeNull();
    expect(Math.hypot(me.x + way.dx * 0.5 - gate.x, me.z + way.dz * 0.5 - gate.z)).toBeGreaterThanOrEqual(2.2);
    expect(way.dz).toBeGreaterThan(0);
  });

  test("off its ground, it steps back on", () => {
    const me = { x: -6, z: 1 };
    const boss = { x: -2, z: 1 };
    expect(wayAway(me, boss, box, []).dx).toBeGreaterThan(0);
  });

  test("boxed in with nowhere further off, no step", () => {
    const tight = { minX: 0, maxX: 0.2, minZ: 0, maxZ: 0.2 };
    expect(wayAway({ x: 0.1, z: 0.1 }, { x: 0.1, z: 1 }, tight, [])).toBeNull();
  });
});
