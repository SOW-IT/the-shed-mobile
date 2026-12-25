import { afterEach, describe, expect, test, vi } from "vitest";
import { PLAINS, edgesOf } from "../../shared/plains";
import { BOSS_KEEPS, holdBox, upIsMinusZ, wayAway, wayOutOfCorner } from "./plainsBossCheck.mjs";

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

  test("a way a tree stopped is left out, and the next best taken", () => {
    const me = { x: 4, z: 1 };
    const boss = { x: 6, z: 1 };
    const straight = wayAway(me, boss, box, []);
    const next = wayAway(me, boss, box, [], [straight]);
    expect(next).not.toEqual(straight);
    expect(off(me, next, boss)).toBeGreaterThan(2);
    expect(wayAway(me, boss, box, [], [straight, next])).not.toEqual(next);
  });

  test("off its ground, it steps back on", () => {
    // Knocked 1.5 past the edge, with the boss just inside: the way it takes brings it nearer the ground.
    const me = { x: box.minX - 1.5, z: 1 };
    const way = wayAway(me, { x: box.minX + 1, z: 1 }, box, []);
    expect(way.dx).toBeGreaterThan(0);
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

describe("wayOutOfCorner", () => {
  const box = holdBox(edgesOf("mountains3"), BOSS_KEEPS.mountains3);

  test("in a corner of its ground with the boss on the diagonal, no step is further off, so it walks out along the edge with the most room", () => {
    // Fable on #988: the Warrior at the box's corner, the boss 2 east and 2 south of it.
    const me = { x: box.minX, z: box.minZ };
    const boss = { x: me.x + 2, z: me.z + 2 };
    expect(wayAway(me, boss, box, [])).toBeNull();
    const roomEast = box.maxX - me.x;
    const roomSouth = box.maxZ - me.z;
    expect(wayOutOfCorner(me, box, [])).toEqual(roomEast >= roomSouth ? { dx: 1, dz: 0 } : { dx: 0, dz: 1 });
  });

  test("never toward a gate", () => {
    const me = { x: box.minX, z: box.minZ };
    const gate = { x: me.x + 2.5, z: me.z - 0.5 };
    const way = wayOutOfCorner(me, box, [gate]);
    expect(way).toEqual({ dx: 0, dz: 1 });
  });

  test("no room any way, no way", () => {
    expect(wayOutOfCorner({ x: 0.1, z: 0.1 }, { minX: 0, maxX: 0.2, minZ: 0, maxZ: 0.2 }, [])).toBeNull();
  });
});

/**
 * A page whose fighter walks `up` a millisecond on z with ArrowUp and the other way with ArrowDown, but for the `blocked`
 * keys. Its clock moves 5 ms a look. A monster's hit at `knock.at` slides it 1 unit one way over 200 ms, and it can't walk
 * meanwhile (KNOCKBACK and KNOCK_MS, shared/plains.ts).
 */
const walker = (up, blocked = [], knock = null) => {
  const seen = { me: { z: 0 }, now: 0 };
  vi.stubGlobal("window", { seen });
  const held = new Set();
  const tick = () => {
    seen.now += 5;
    if (knock && seen.now > knock.at && seen.now <= knock.at + 200) seen.me.z += (knock.way * 5) / 200;
    else for (const key of held) if (!blocked.includes(key)) seen.me.z += (key === "ArrowUp" ? up : -up) * 5;
  };
  const waitForFunction = async (holds, arg, { timeout = 60_000 } = {}) => {
    for (const until = seen.now + timeout; !holds(arg); tick()) if (seen.now >= until) throw new Error("timed out");
  };
  const look = async (read) => {
    tick();
    return read();
  };
  return { held, evaluate: look, keyboard: { down: async (key) => held.add(key), up: async (key) => held.delete(key) }, waitForFunction };
};
const WALK = 2.2 / 1000;

afterEach(() => vi.unstubAllGlobals());

test("tells which way ArrowUp walks, against the top fence too, and leaves no key held", async () => {
  for (const blocked of [[], ["ArrowUp"]]) {
    for (const up of [-WALK, WALK]) {
      const page = walker(up, blocked);
      expect(await upIsMinusZ(page)).toBe(up < 0);
      expect(page.held.size).toBe(0);
    }
  }
  await expect(upIsMinusZ(walker(WALK, ["ArrowUp", "ArrowDown"]))).rejects.toThrow("neither");
});

test("a monster's knock, whenever it comes, doesn't turn the fighter upside down", async () => {
  const wrong = [];
  for (const up of [-WALK, WALK]) for (const way of [-1, 1]) for (let at = -200; at <= 1000; at += 10) if ((await upIsMinusZ(walker(up, [], { at, way }))) !== up < 0) wrong.push({ up, way, at });
  expect(wrong).toEqual([]);
});
